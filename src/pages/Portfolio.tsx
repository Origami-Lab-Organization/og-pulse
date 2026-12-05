import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { PortfolioKanbanBoard } from '@/components/portfolio/PortfolioKanbanBoard'
import { PortfolioKPIBar } from '@/components/portfolio/PortfolioKPIBar'
import { PortfolioFilters } from '@/components/portfolio/PortfolioFilters'
import { PortfolioCancelados } from '@/components/portfolio/PortfolioCancelados'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCanceladosDoPortfolio } from '@/hooks/useCanceladosDoPortfolio'
import { separarCancelados } from '@/lib/canceladosDoPortfolio'
import { usePortfolioProjects, PortfolioProject } from '@/hooks/usePortfolioProjects'
import { AppLayout } from '@/components/layout/AppLayout'
import { useCatalogoDosProjetos } from '@/hooks/useCatalogoDosProjetos'
import { FILTRO_VAZIO, servicosDoFiltro, type EscolhaDoFiltro } from '@/lib/catalogo'
import { useAuth } from '@/contexts/AuthContext'
import { useHideValuesPreference } from '@/contexts/HideValuesContext'
import { alertsOf, portfolioKpis, portfolioMargin } from '@/lib/portfolioBoard'
import { usePortfolioForecasts } from '@/hooks/usePortfolioForecasts'
import { usePortfolioGoals } from '@/hooks/usePortfolioGoals'
import { usePlanningReadiness } from '@/hooks/useProjectPlanning'
import { planningAlerts } from '@/lib/projectPlanning'
import {
  PORTFOLIO_STAGE,
  type AcessoAoPortfolio,
  type PortfolioProjectForecast,
  type PortfolioScope,
} from '@/types/portfolio'
import {
  acessoAoPortfolio,
  alcanceInicial,
  equipeDoFiltro,
  gerenteDoFiltro,
  rotuloDoAlcance,
} from '@/lib/acessoAoPortfolio'

import { useEncerramentosDoPortfolio } from '@/hooks/useEncerramento'
import { pendenciasDeEncerramento } from '@/lib/encerramento'
import { usePrazoDaRenovacao } from '@/hooks/useRegrasDeRenovacao'
import { pendenciaDaLinhaDeBase, semOrcamento } from '@/lib/linhaDeBase'
import { useProjetosComLinhaDeBase } from '@/hooks/useLinhaDeBase'

const SEM_PENDENCIAS = () => []

/**
 * Quem abre a tela e com que alcance (US-0089). O GP abre nos próprios projetos; o admin, em todos;
 * quem não tem `portfolio:ler` não escolhe alcance. É escolha da tela: a leitura e a escrita
 * continuam governadas pelo RLS (.harness/patterns/security.md).
 */
function useAlcanceDoPortfolio() {
  const { employee, can } = useAuth()
  const employeeId = employee?.id
  const isAdmin = Boolean(employee?.isAdmin)
  const acesso = useMemo(() => acessoAoPortfolio(can), [can])
  const [scope, setScope] = useState<PortfolioScope>('all')
  const didApplyInitialScope = useRef(false)

  useEffect(() => {
    if (didApplyInitialScope.current || !employeeId) return
    setScope(alcanceInicial(acesso, isAdmin))
    didApplyInitialScope.current = true
  }, [employeeId, isAdmin, acesso])

  return { acesso, scope, setScope, employeeId, isAdmin }
}

/**
 * Indicadores, metas e margem: a tela só os mostra com `financeiro:ler`, e só então os pede. O
 * recebido do ano lê todos, cancelados inclusive; a margem e o forecast, só os do quadro (US-0095).
 */
function useNumerosDoPortfolio(projects: PortfolioProject[], ativos: PortfolioProject[], year: number, acesso: AcessoAoPortfolio) {
  const kpis = useMemo(() => portfolioKpis(projects, year), [projects, year])
  const { data: goals } = usePortfolioGoals(year, { ativo: acesso.metas })
  const forecasts = usePortfolioForecasts(ativos, { ativo: acesso.valores })
  const margin = useMemo(() => portfolioMargin([...forecasts.byProject.values()]), [forecasts.byProject])
  return { kpis, goals: goals ?? null, margin, forecasts }
}

/** Prontidão do planejamento ("N de M obrigatórios") e as pendências do sino de cada card. */
/**
 * A marca "Sem orçamento" (para todos) e a pendência de quem está em andamento sem linha de base (só com
 * `financeiro:ler`, que lê a linha de base), pela regra única de `linhaDeBase` (US-0094).
 */
function useLinhaDeBaseDoPortfolio(projects: PortfolioProject[], comValores: boolean) {
  const { linhaEServico, carregando } = useCatalogoDosProjetos()
  const portfolioDe = useCallback(
    (project: PortfolioProject) => linhaEServico(project.service_line ?? null)?.linha?.portfolio,
    [linhaEServico],
  )
  const semOrcamentoDe = useCallback(
    (project: PortfolioProject) => !carregando && semOrcamento(project, portfolioDe(project)),
    [carregando, portfolioDe],
  )
  const ids = useMemo(() => projects.filter(semOrcamentoDe).map((project) => project.id), [projects, semOrcamentoDe])
  const { data: comLinhaDeBase } = useProjetosComLinhaDeBase(ids, comValores)
  const pendenciaDe = useCallback(
    (project: PortfolioProject) =>
      comLinhaDeBase ? pendenciaDaLinhaDeBase(project, portfolioDe(project), comLinhaDeBase.has(project.id)) : [],
    [comLinhaDeBase, portfolioDe],
  )
  return { semOrcamentoDe, pendenciaDe }
}

function usePendenciasDoPortfolio(
  projects: PortfolioProject[],
  byProject: Map<string, PortfolioProjectForecast>,
  hideValues: boolean,
  today: string,
  comValores: boolean,
) {
  const planningProjects = useMemo(
    () =>
      projects
        .filter((project) => project.portfolio_stage === PORTFOLIO_STAGE.PLANNING)
        .map((project) => ({ ...project, hasClient: Boolean(project.client) })),
    [projects],
  )
  const { data: readiness } = usePlanningReadiness(planningProjects)
  const { linhaEServico, carregando: carregandoCatalogo } = useCatalogoDosProjetos()
  // US-0098: o prazo da renovação pela regra da linha ou do serviço.
  const { prazoDe, carregando: carregandoPrazo } = usePrazoDaRenovacao()
  const { data: encerramentos } = useEncerramentosDoPortfolio()
  const { semOrcamentoDe, pendenciaDe } = useLinhaDeBaseDoPortfolio(projects, comValores)
  const planningOf = useCallback((project: PortfolioProject) => readiness?.get(project.id), [readiness])
  const projectAlerts = useCallback(
    (project: PortfolioProject) => [
      ...alertsOf(project, today, byProject.get(project.id), hideValues),
      ...planningAlerts(readiness?.get(project.id)),
      // US-0094: sem orçamento e sem linha de base, a pendência que leva ao planejamento.
      ...pendenciaDe(project),
      // US-0043: decidir a renovação e os entregáveis de encerramento (depois do catálogo, que diz a linha).
      ...(carregandoCatalogo || carregandoPrazo
        ? []
        : pendenciasDeEncerramento(
            project,
            { portfolio: linhaEServico(project.service_line ?? null)?.linha?.portfolio, prazoDaRenovacao: prazoDe(project.service_line) },
            encerramentos?.get(project.id) ?? { decisao: null, entregaveis: [] },
            today,
          )),
    ],
    [today, byProject, hideValues, readiness, linhaEServico, prazoDe, encerramentos, carregandoCatalogo, carregandoPrazo, pendenciaDe],
  )
  return { planningOf, projectAlerts, semOrcamentoDe }
}

/** O quadro carregando: quatro colunas em esqueleto. */
function EsqueletoDoQuadro() {
  return (
    <div className='grid grid-cols-[repeat(4,minmax(260px,1fr))] gap-4 overflow-x-auto'>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i}>
          <Skeleton className='mb-2 h-10 w-full rounded-t-lg' />
          <Skeleton className='h-32 w-full' />
          <Skeleton className='mt-2 h-32 w-full' />
        </div>
      ))}
    </div>
  )
}

/**
 * Portfólio de Projetos (US-0034, US-0035): indicadores com o período escrito, quadro com
 * Planejamento, Entrega de Valor, Encerramento (pela data de fim) e Concluído no ano.
 * Sem visão em lista e sem selo de alcance: o alcance é o filtro "Meus projetos | Todos".
 *
 * US-0089: abre para todos que leem projetos. Sem `portfolio:ler`, só os projetos de que a pessoa
 * faz parte e sem o filtro de alcance; sem `financeiro:ler`, sem indicadores, metas, olho, valor
 * e sino — e a consulta nem pede o financeiro (`acessoAoPortfolio`).
 */
export default function Portfolio() {
  const [searchQuery, setSearchQuery] = useState('')
  const [clientId, setClientId] = useState('')
  const [escolha, setEscolha] = useState<EscolhaDoFiltro>(FILTRO_VAZIO)
  const { services } = useCatalogoDosProjetos()
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [hideValues] = useHideValuesPreference()
  const { acesso, scope, setScope, employeeId, isAdmin } = useAlcanceDoPortfolio()

  const canEditProject = (project: PortfolioProject) => isAdmin || project.manager_id === employeeId

  const { data: projects = [], isLoading } = usePortfolioProjects(searchQuery, {
    clientId,
    servicos: servicosDoFiltro(escolha, services),
    managerId: gerenteDoFiltro(acesso, scope, employeeId),
    comValores: acesso.valores,
    equipeDe: equipeDoFiltro(acesso, employeeId),
  })
  const yearNumber = Number(year)
  const today = format(new Date(), 'yyyy-MM-dd')
  const { ativos, cancelados } = useMemo(() => separarCancelados(projects), [projects])
  const { kpis, goals, margin, forecasts } = useNumerosDoPortfolio(projects, ativos, yearNumber, acesso)
  const { planningOf, projectAlerts, semOrcamentoDe } = usePendenciasDoPortfolio(ativos, forecasts.byProject, hideValues, today, acesso.valores)
  const doAno = useCanceladosDoPortfolio(cancelados, yearNumber)

  return (
    <AppLayout title='Portfólio de Projetos' description='Projetos em execução, receita do ano e o que vem a seguir.'>
      <div className='flex flex-col gap-4'>
        {acesso.valores && (
          <PortfolioKPIBar
            kpis={kpis}
            year={yearNumber}
            scopeLabel={rotuloDoAlcance(acesso, scope)}
            goals={goals}
            margin={margin}
            isLoading={isLoading}
            isMarginLoading={forecasts.isLoading}
          />
        )}

        <div className='flex flex-wrap items-center gap-3'>
          <PortfolioFilters
            clientId={clientId}
            escolha={escolha}
            year={year}
            scope={scope}
            onClientChange={setClientId}
            onEscolhaChange={setEscolha}
            onYearChange={setYear}
            onScopeChange={setScope}
            mostraAlcance={acesso.todosOsProjetos}
          />
          <div className='relative min-w-[260px] flex-1'>
            <Search className='absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              placeholder='Buscar por projeto, cliente ou gerente...'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className='w-full pl-9'
              aria-label='Buscar projeto'
            />
          </div>
        </div>

        <Tabs defaultValue='quadro'>
          <TabsList>
            <TabsTrigger value='quadro'>Quadro</TabsTrigger>
            <TabsTrigger value='cancelados'>Cancelados</TabsTrigger>
          </TabsList>
          <TabsContent value='quadro' className='mt-4'>
            {isLoading ? (
              <EsqueletoDoQuadro />
            ) : (
              <PortfolioKanbanBoard
                projects={ativos}
                year={yearNumber}
                today={today}
                canEditProject={canEditProject}
                hideValues={hideValues}
                alertsOf={acesso.valores ? projectAlerts : SEM_PENDENCIAS}
                planningOf={planningOf}
                mostraValores={acesso.valores}
                semOrcamentoDe={semOrcamentoDe}
              />
            )}
          </TabsContent>
          <TabsContent value='cancelados' className='mt-4'>
            <PortfolioCancelados
              linhas={doAno.linhas}
              mostraValores={acesso.valores}
              hideValues={hideValues}
              isLoading={isLoading || doAno.carregando}
            />
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  )
}
