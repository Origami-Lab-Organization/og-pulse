import { NENHUM_SERVICO, SEM_SERVICO } from '@/lib/catalogo.constants';
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { PortfolioStage } from '@/types/portfolio';
import { colunasDoPortfolio, filtroDaEquipe } from '@/lib/acessoAoPortfolio';
import { projetosDaEquipe } from '@/services/projectMembershipService';
import { getEmployeeDirectoryMap, withDirectoryIdentity } from '@/services/employeeDirectoryService';

export interface PortfolioProject {
  id: string;
  name: string;
  /** Marcas de tipo (ADR-0035, ADR-0049): decidem o que mostrar no lugar do cliente. */
  is_billable?: boolean;
  is_internal_product?: boolean;
  /** Orçamento vendido; sem ele, o projeto leva a marca "Sem orçamento" e tem linha de base (US-0094). */
  budget_id?: string | null;
  manager_id: string | null;
  /** Valor do contrato. Ausente para quem não lê o financeiro: a consulta nem o pede (US-0089). */
  total_value?: number;
  start_date: string;
  end_date: string | null;
  completed_date?: string | null;
  is_continuous: boolean;
  portfolio_stage: PortfolioStage;
  /** Marca Cancelado (US-0095): o quadro não mostra; a aba "Cancelados" mostra, pelo ano. */
  cancelled_at?: string | null;
  /** A pessoa (employees.id) que cancelou. */
  cancelled_by?: string | null;
  cancellation_reason?: string | null;
  prospect_id: string | null;
  client?: {
    id: string;
    company_name: string;
    trading_name: string | null;
  };
  service_line?: string;
  service?: {
    name: string;
    billing_type: string;
  } | null;
  manager?: {
    id: string;
    nome: string;
    cargo: string;
  };
  /** Parcelas do projeto. Ausentes para quem não lê o financeiro (US-0089). */
  installments?: {
    value: number;
    status: string;
    due_date: string;
  }[];
}

interface PortfolioFilters {
  searchQuery?: string;
  clientId?: string;
  /** Serviços aceitos pelo filtro de linha e serviço (US-0048); nulo = todos. */
  servicos?: string[] | typeof SEM_SERVICO | null;
  managerId?: string;
  year?: number;
  /** Pede o valor do contrato e as parcelas (`financeiro:ler`, US-0089). Padrão: sim. */
  comValores?: boolean;
  /** Sem `portfolio:ler`: só os projetos que esta pessoa gere ou de cuja equipe faz parte (US-0089). */
  equipeDe?: string;
}

/** O que a consulta recebe, já resolvido dos filtros. */
interface ConsultaDoPortfolio {
  tenantId: string;
  clientId?: string;
  servicos: string[] | typeof SEM_SERVICO | null;
  managerId?: string;
  comValores: boolean;
  equipeDe?: string;
}

function filterPortfolioBySearch(projects: PortfolioProject[], searchQuery?: string) {
  if (!searchQuery) return projects;
  const q = searchQuery.toLowerCase();
  return projects.filter(p =>
    p.name.toLowerCase().includes(q) ||
    (p.client?.company_name || '').toLowerCase().includes(q) ||
    (p.client?.trading_name || '').toLowerCase().includes(q) ||
    (p.manager?.nome || '').toLowerCase().includes(q)
  );
}

/**
 * A base da consulta: as colunas (com ou sem o financeiro) e o que nunca entra no portfólio. O
 * cancelado vem (US-0095): sai do quadro, entra na aba "Cancelados" e no recebido do ano.
 */
function consultaBase(c: ConsultaDoPortfolio) {
  return supabase
    .from('projects')
    .select(colunasDoPortfolio(c.comValores))
    .eq('tenant_id', c.tenantId)
    // Produto interno é gerido na tela Produtos, não no portfólio de projetos (ADR-0049).
    .eq('is_internal_product', false);
}

type ConsultaDeProjetos = ReturnType<typeof consultaBase>;

/** Os filtros de cliente, linha/serviço e GP — escolhas da tela, não regra de autorização. */
function comFiltrosDaTela(query: ConsultaDeProjetos, c: ConsultaDoPortfolio): ConsultaDeProjetos {
  let filtrada = query;
  if (c.clientId) filtrada = filtrada.eq('client_id', c.clientId);
  // US-0048: linha e serviço; linha sem serviço não traz projeto nenhum.
  if (c.servicos === SEM_SERVICO) filtrada = filtrada.is('service_line', null);
  else if (c.servicos) filtrada = filtrada.in('service_line', c.servicos.length ? c.servicos : [NENHUM_SERVICO]);
  // Seguindo .harness/patterns/security.md: a leitura ampla depende de RLS por tenant.
  if (c.managerId) filtrada = filtrada.eq('manager_id', c.managerId);
  return filtrada;
}

/** A consulta de `projects` com os filtros da tela e, sem `portfolio:ler`, o recorte da equipe. */
async function consultarProjetos(c: ConsultaDoPortfolio) {
  let query = comFiltrosDaTela(consultaBase(c), c);
  // US-0089: sem `portfolio:ler`, a lista certa para a pessoa (não é proteção de dado).
  if (c.equipeDe) query = query.or(filtroDaEquipe(c.equipeDe, await projetosDaEquipe(c.equipeDe)));

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    console.error('Error fetching portfolio projects:', error);
    throw error;
  }
  return (data ?? []) as unknown[];
}

/**
 * total_value vive em project_financials (PUL-164): reexposto na raiz para não mudar o contrato dos
 * consumidores do portfólio. Sem `financeiro:ler` a consulta não o pede e o campo fica ausente —
 * nada de R$ 0 no lugar do valor que o banco não entrega (US-0089).
 */
function comValorDoContrato(linhas: unknown[], comValores: boolean): PortfolioProject[] {
  if (!comValores) return linhas as PortfolioProject[];
  return linhas.map((row) => {
    const record = row as Record<string, unknown>;
    const financials = record.financials as { total_value?: number | null } | null | undefined;
    return { ...record, total_value: Number(financials?.total_value ?? 0) };
  }) as unknown as PortfolioProject[];
}

/** O serviço de cada projeto (`service_line` é texto: projetos antigos podem ter slug no lugar do id). */
async function comServicos(projects: PortfolioProject[], tenantId: string): Promise<PortfolioProject[]> {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const serviceIds = [...new Set(
    projects.map(p => p.service_line).filter((s): s is string => !!s && uuidPattern.test(s))
  )];
  let serviceMap = new Map<string, { name: string; billing_type: string }>();
  if (serviceIds.length > 0) {
    const { data: services, error: svcError } = await supabase
      .from('services')
      .select('id, name, billing_type')
      .eq('tenant_id', tenantId)
      .in('id', serviceIds);
    if (svcError) {
      console.error('Error fetching services for portfolio:', svcError);
    }
    serviceMap = new Map(
      (services || []).map(s => [s.id, { name: s.name, billing_type: s.billing_type ?? '' }])
    );
  }
  return projects.map(p => ({
    ...p,
    service: p.service_line ? (serviceMap.get(p.service_line) ?? null) : null,
  }));
}

/** Os filtros da tela, com o padrão de cada um (com valores, sem recorte da equipe). */
function consultaDosFiltros(tenantId: string, filters: PortfolioFilters = {}): ConsultaDoPortfolio {
  const { clientId, servicos = null, managerId, comValores = true, equipeDe } = filters;
  return { tenantId, clientId, servicos, managerId, comValores, equipeDe };
}

/**
 * Quem não é admin nem gerente não lê `employees` de terceiros (PUL-162): sem `portfolio:ler`, o GP
 * do card vem do diretório, como em Meus Projetos.
 */
async function comGerenteDoDiretorio(projects: PortfolioProject[], c: ConsultaDoPortfolio, queryClient: QueryClient) {
  if (!c.equipeDe) return projects;
  const diretorio = await getEmployeeDirectoryMap(queryClient);
  return withDirectoryIdentity(projects, diretorio, { idField: 'manager_id', embedField: 'manager' });
}

export const usePortfolioProjects = (searchQuery?: string, filters?: PortfolioFilters) => {
  const { employee } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = employee?.tenant_id;
  const consulta = consultaDosFiltros(tenantId ?? '', filters);

  // A busca filtra no cliente, sobre o cache (`select`): na chave, cada tecla relia todos os
  // projetos com todas as parcelas. O ano também não entra — a consulta não o usa.
  return useQuery({
    queryKey: ['portfolio-projects', tenantId, consulta.clientId, consulta.servicos, consulta.managerId, consulta.comValores, consulta.equipeDe],
    select: (projects) => filterPortfolioBySearch(projects, searchQuery),
    queryFn: async () => {
      // O array de parcelas NÃO é recortado por ano. Os cartões, a tabela e a barra
      // de KPI passaram a exibir o VALOR DO CONTRATO (não a soma das parcelas do
      // ano), e o gerador de PDF de receita faz o próprio recorte anual — com o
      // tratamento correto de data (meio-dia local). Pré-filtrar aqui truncava o
      // insumo dele: escolher 2027 no portfólio deixava o PDF de 2026 vazio.
      const projects = comValorDoContrato(await consultarProjetos(consulta), consulta.comValores);
      return comServicos(await comGerenteDoDiretorio(projects, consulta, queryClient), consulta.tenantId);
    },
    enabled: !!tenantId,
  });
};

export const useUpdatePortfolioStage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      projectId,
      newStage,
      completedDate,
    }: {
      projectId: string;
      newStage: PortfolioStage;
      completedDate?: string;
    }) => {
      // Seguindo .harness/patterns/security.md: manter payload tipado evita enviar campos fora do schema.
      // Só a fase: o status antigo segue a fase no banco (US-0095).
      const updateData: {
        portfolio_stage: PortfolioStage;
        completed_date?: string | null;
      } = { portfolio_stage: newStage };
      if (newStage === 'completed') updateData.completed_date = completedDate;
      const { data, error } = await supabase
        .from('projects')
        .update(updateData)
        .eq('id', projectId)
        // Colunas explícitas: `select()` pediria as condições comerciais, que dão 42501 (US-0087).
        .select('id, portfolio_stage, completed_date')
        .single();

      if (error) {
        console.error('Error updating portfolio stage:', error);
        throw error;
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio-projects'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['project'] });
      toast({
        title: 'Projeto movido',
        description: 'O estágio do projeto foi atualizado.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro ao mover projeto',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};
