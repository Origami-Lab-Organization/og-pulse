import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProjectHeader } from '@/components/projects/detail/ProjectHeader';
import { projectTabClass } from '@/components/projects/detail/projectTabClass';
import { ProjectActivitiesTab } from '@/components/projects/detail/ProjectActivitiesTab';
import { ProjectFilesTab } from '@/components/projects/detail/ProjectFilesTab';
import { ProjectEmailsTab } from '@/components/projects/detail/ProjectEmailsTab';
import { ProjectMeetingsTab } from '@/components/projects/detail/meetings/ProjectMeetingsTab';
import { MyProjectOKRsTab } from '@/components/my-projects/MyProjectOKRsTab';
import { MyProjectScheduleTab } from '@/components/my-projects/MyProjectScheduleTab';
import { MyProjectStakeholdersTab } from '@/components/my-projects/MyProjectStakeholdersTab';
import { EquipeDoMembro } from '@/components/projects/membro/EquipeDoMembro';
import { VisaoGeralDoMembro } from '@/components/projects/membro/VisaoGeralDoMembro';
import { useAuth } from '@/contexts/AuthContext';
import { useProject } from '@/hooks/useProjects';
import { useDadosDoMembro } from '@/hooks/useDadosDoMembro';
import { abaInicialDoMembro, abasDoMembro, estadoDaTelaDoMembro, trilhaDoProjeto } from '@/lib/visaoDoMembro';
import { AbaDoMembro, EstadoDaTelaDoMembro, EstagioDoProjeto, ProjecaoDoProjeto, type DadosDoMembro } from '@/types/visaoDoMembro';
import type { ProjectWithRelations } from '@/types/project';

const ROTULO_DA_ABA: Record<AbaDoMembro, string> = {
  [AbaDoMembro.VISAO_GERAL]: 'Visão Geral',
  [AbaDoMembro.OBJETIVOS]: 'Objetivos',
  [AbaDoMembro.ROADMAP]: 'Roadmap',
  [AbaDoMembro.EQUIPE]: 'Equipe',
  [AbaDoMembro.STAKEHOLDERS]: 'Stakeholders',
  [AbaDoMembro.ATIVIDADES]: 'Atividades',
  [AbaDoMembro.ARQUIVOS]: 'Arquivos',
  [AbaDoMembro.EMAILS]: 'E-mails',
  [AbaDoMembro.REUNIOES]: 'Reuniões',
};

interface ConteudoProps {
  project: ProjectWithRelations;
  dados: DadosDoMembro;
  employeeId: string | undefined;
  mesDeReferencia: Date;
}

/** As abas do membro: só leitura, menos as próprias atividades, arquivos, e-mails e reuniões. */
function AbasDoMembro(props: ConteudoProps) {
  const { project, dados, employeeId, mesDeReferencia } = props;
  const { can } = useAuth();
  const [searchParams] = useSearchParams();
  const abas = abasDoMembro({ podeVerEmails: can('email-projeto:ler'), podeVerReunioes: can('transcricao:ler') });
  const concluido = project.portfolio_stage === EstagioDoProjeto.CONCLUIDO;
  // Mesma pergunta de `can_manage_project`: quem gere qualquer projeto ou o GP dele.
  const geriProjeto = can('projeto:gerir-qualquer') || project.manager_id === employeeId;

  return (
    <Tabs defaultValue={abaInicialDoMembro(searchParams.get('tab'), abas)} className="w-full">
      <div className="border-b border-border">
        <div className="min-w-0 overflow-x-auto">
          <TabsList className="inline-flex h-auto w-max items-stretch gap-1 rounded-none bg-transparent p-0 text-muted-foreground">
            {abas.map((aba) => (
              <TabsTrigger key={aba} value={aba} className={projectTabClass}>{ROTULO_DA_ABA[aba]}</TabsTrigger>
            ))}
          </TabsList>
        </div>
      </div>

      <TabsContent value={AbaDoMembro.VISAO_GERAL} className="mt-6">
        <VisaoGeralDoMembro project={project} dados={dados} employeeId={employeeId} mesDeReferencia={mesDeReferencia} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.OBJETIVOS} className="mt-6">
        <MyProjectOKRsTab okrs={dados.objetivos} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.ROADMAP} className="mt-6">
        <MyProjectScheduleTab phases={dados.roadmap} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.EQUIPE} className="mt-6">
        <EquipeDoMembro equipe={dados.equipe} employeeId={employeeId} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.STAKEHOLDERS} className="mt-6">
        <MyProjectStakeholdersTab stakeholders={dados.stakeholders} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.ATIVIDADES} className="mt-6">
        <ProjectActivitiesTab project={project} isReadOnly={concluido} />
      </TabsContent>
      <TabsContent value={AbaDoMembro.ARQUIVOS} className="mt-6">
        <ProjectFilesTab projectId={project.id} canManageFolders={false} isReadOnly={concluido} />
      </TabsContent>
      {abas.includes(AbaDoMembro.EMAILS) && (
        <TabsContent value={AbaDoMembro.EMAILS} className="mt-6">
          <ProjectEmailsTab projectId={project.id} canManageProject={geriProjeto} />
        </TabsContent>
      )}
      {abas.includes(AbaDoMembro.REUNIOES) && (
        <TabsContent value={AbaDoMembro.REUNIOES} className="mt-6">
          <ProjectMeetingsTab projectId={project.id} canRequest={can('transcricao:solicitar')} canManageProject={geriProjeto} />
        </TabsContent>
      )}
    </Tabs>
  );
}

function Carregando() {
  return (
    <AppLayout title="Carregando..." hideHeader>
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-64 w-full" />
      </div>
    </AppLayout>
  );
}

function SemAcesso(props: { titulo: string; onVoltar: () => void; onTentarDeNovo?: () => void }) {
  const { titulo, onVoltar, onTentarDeNovo } = props;
  return (
    <AppLayout title={titulo} breadcrumbs={[{ label: 'Meus Projetos', href: '/my-projects' }, { label: titulo }]}>
      <div className="flex h-64 flex-col items-center justify-center gap-4 text-center">
        <p className="text-muted-foreground">{titulo}</p>
        <div className="flex gap-2">
          {onTentarDeNovo && <Button onClick={onTentarDeNovo}>Tentar de novo</Button>}
          <Button variant={onTentarDeNovo ? 'outline' : 'default'} onClick={onVoltar}>Voltar para Meus Projetos</Button>
        </div>
      </div>
    </AppLayout>
  );
}

/**
 * O projeto para quem está alocado sem gerenciá-lo (US-0086): a mesma tela por "Meus Projetos" e
 * por `/projects/:id`. O projeto vem na projeção do membro (sem custo/hora, salário ou valor do
 * contrato) e a equipe e as horas por RPC, só as da própria pessoa.
 */
export function ProjetoVistoPeloMembro(props: { projectId: string }) {
  const { projectId } = props;
  const navigate = useNavigate();
  const { employee, can } = useAuth();
  const mesDeReferencia = useMemo(() => new Date(), []);
  const projeto = useProject(projectId, ProjecaoDoProjeto.DO_MEMBRO);
  const dados = useDadosDoMembro(projectId, mesDeReferencia);
  const voltar = () => navigate('/my-projects');

  const estado = estadoDaTelaDoMembro({
    carregando: projeto.isLoading || dados.isLoading,
    falhou: Boolean(projeto.error || dados.error),
    temProjeto: Boolean(projeto.data),
    dados: dados.data,
    employeeId: employee?.id,
  });
  if (estado === EstadoDaTelaDoMembro.CARREGANDO) return <Carregando />;
  if (estado === EstadoDaTelaDoMembro.FALHOU) {
    return (
      <SemAcesso
        titulo="Não foi possível abrir o projeto"
        onVoltar={voltar}
        onTentarDeNovo={() => { void projeto.refetch(); void dados.refetch(); }}
      />
    );
  }
  if (estado === EstadoDaTelaDoMembro.SEM_ACESSO) {
    return <SemAcesso titulo="Você não tem acesso a este projeto" onVoltar={voltar} />;
  }
  const project = projeto.data as ProjectWithRelations;
  const dadosDoMembro = dados.data as DadosDoMembro;

  const trilha = trilhaDoProjeto({
    produtoInterno: Boolean(project.is_internal_product),
    podeVerPortfolio: can('portfolio:ler'),
    podeVerProdutos: can('produto:ler'),
  });

  return (
    <AppLayout title={project.name} hideHeader>
      <div className="space-y-4">
        <ProjectHeader project={project} trilha={trilha} />
        {project.portfolio_stage === EstagioDoProjeto.PLANEJAMENTO && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-info/30 bg-info-subtle p-3 text-sm text-info-emphasis">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
            <span>Este projeto está sendo planejado.</span>
          </div>
        )}
        <AbasDoMembro project={project} dados={dadosDoMembro} employeeId={employee?.id} mesDeReferencia={mesDeReferencia} />
      </div>
    </AppLayout>
  );
}
