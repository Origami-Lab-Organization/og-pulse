import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Edit, Lock, Trash2, MoreVertical, Archive, Eye, EyeOff, Ban } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ProjectHeader } from "@/components/projects/detail/ProjectHeader";
import { projectTabClass } from "@/components/projects/detail/projectTabClass";
import { ProjectOverviewTab } from "@/components/projects/detail/ProjectOverviewTab";
import { AcoesDeEncerramentoDoProjeto } from "@/components/projects/detail/encerramento/AcoesDeEncerramento";
import { NovaOportunidadeDoProjeto } from "@/components/projects/detail/extensao/NovaOportunidadeDoProjeto";
import { ProjectCostsTab } from "@/components/projects/detail/ProjectCostsTab";
import { ProjectFinancialTab } from "@/components/projects/detail/ProjectFinancialTab";
import { ProjectOKRsTab } from "@/components/projects/detail/ProjectOKRsTab";
import { ProjectStakeholdersTab } from "@/components/projects/detail/ProjectStakeholdersTab";
import { ProjectRoadmapTab } from "@/components/projects/detail/ProjectRoadmapTab";
import { ProjectPlanningView } from "@/components/projects/planning/ProjectPlanningView";
import { PlanningHeaderMeta } from "@/components/projects/planning/PlanningHeaderMeta";
import { planningSinceText } from "@/lib/projectPlanning";
import { ProjectActivitiesTab } from "@/components/projects/detail/ProjectActivitiesTab";
import { EquipeTab } from "@/components/projects/detail/EquipeTab";
import { ProjectEmailsTab } from "@/components/projects/detail/ProjectEmailsTab";
import { ProjectFilesTab } from "@/components/projects/detail/ProjectFilesTab";
import { ProjectMeetingsTab } from "@/components/projects/detail/meetings/ProjectMeetingsTab";
import { useProjectAllocations } from "@/hooks/useProjectRoles";
import { ProjetoVistoPeloMembro } from "@/components/projects/membro/ProjetoVistoPeloMembro";
import { TRILHA_PORTFOLIO, trilhaDoProjeto } from "@/lib/visaoDoMembro";
import {
  abaPermitida,
  acessoAsParcelas,
  podeVerValoresDoProjeto,
  camposDaEdicaoDoProjeto,
  financeiroNaEdicao,
  telaDoProjeto,
} from "@/lib/acessoAoProjeto";
import { TelaDoProjeto } from "@/types/acessoAoProjeto";
import { ProjectFormDialog } from "@/components/projects/ProjectFormDialog";
import { MarcarComoCancelado, ProjectRemoveDialog } from "@/components/projects/ProjectRemoveDialog";
import { DesfazerCancelamento } from "@/components/projects/detail/cancelamento/DesfazerCancelamento";
import { emAndamento, estaCancelado } from "@/lib/projetoEmAndamento";
import { faseDoProjeto } from "@/lib/encerramento";
import { format } from "date-fns";
import {
  useProject,
  useUpdateProject,
  useDeleteProject,
  useCancelarProjeto,
} from "@/hooks/useProjects";
import { useAuth } from "@/contexts/AuthContext";
import { HideValuesProvider, useHideValuesPreference } from "@/contexts/HideValuesContext";
import { HideValuesToggle } from "@/components/layout/HideValuesToggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CreateProjectInput } from "@/types/project";
import type { CapabilityKey } from "@/lib/access/capabilities";
import { useState } from "react";
import { rotuloDoMotivo, type MotivoDoArquivamento } from "@/lib/projetoRemocao.constants";
import { useQueryClient } from "@tanstack/react-query";
import { useSituacaoDaLinhaDeBase } from "@/hooks/useLinhaDeBase";
import { ABA_DO_PLANEJAMENTO } from "@/lib/linhaDeBase";


/**
 * Aba Reuniões com o mesmo alcance do banco: ler é `transcription_readable_project_ids`,
 * pedir é `can_request_meeting_transcription` (gerir qualquer projeto, GP ou alocado) e
 * remover é `can_manage_project`.
 */
function meetingTabAccess(
  can: (capability: CapabilityKey) => boolean,
  canViewActivities: boolean,
  [managesAny, isProjectManager, isMember]: [boolean, boolean, boolean],
) {
  return {
    canView: canViewActivities && can('transcricao:ler'),
    canRequest: can('transcricao:solicitar') && (managesAny || isProjectManager || isMember),
    canRemove: managesAny || isProjectManager,
  };
}

/** Aba que não existe mais (US-0039): o link antigo `?tab=planning` abre a primeira aba. */
// `?tab=planejamento` (US-0094) abre o planejamento só com a pendência da linha de base; sem ela, a 1ª aba.
const REMOVED_TABS = new Set(["planning", ABA_DO_PLANEJAMENTO]);

/** Abas que o link do sino abre para quem não vê a ficha completa. */
const LINKABLE_TABS = new Set(["emails", "reunioes"]);

/**
 * Quem vê a ficha completa abre na aba pedida por `?tab=`. Os demais só chegam por link
 * nas abas E-mails e Reuniões (vindo da caixa de entrada); sem ele, Atividades, como antes.
 */
function pickInitialTab(rawRequested: string | null, canAccessFullProject: boolean): string {
  const requested = rawRequested && !REMOVED_TABS.has(rawRequested) ? rawRequested : null;
  if (canAccessFullProject) return requested || "overview";
  return requested && LINKABLE_TABS.has(requested) ? requested : "activities";
}

function CarregandoProjeto() {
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

/** A tela completa: quem administra ou edita projetos (GP, gerente, admin) ou lê o financeiro. */
function ProjetoCompleto() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { employee, can, loading: authLoading } = useAuth();
  // Direto da capacidade, sem passar pelas conveniências herdadas do papel antigo:
  // uma fonte só para menu, rota e aba (ADR-0027).
  const isAdmin = can('pessoa:editar-papel');
  const isManager = can('projeto:editar');
  /** Alcanca projeto de que nao e o gerente responsavel — metade de `can_manage_project`. */
  const canManageAnyProject = can('projeto:gerir-qualquer');
  const canAccessFullProject = telaDoProjeto(can) === TelaDoProjeto.COMPLETA;
  // Custos, Financeiro, o olho e os cartões de valor: a mesma pergunta da RLS do financeiro (US-0087).
  const podeVerValores = podeVerValoresDoProjeto(can);
  // O Portfólio abre para todos que leem projetos (US-0089): é a volta de todo mundo.
  const homeRoute = TRILHA_PORTFOLIO.href;
  const homeCrumb = TRILHA_PORTFOLIO;
  const initialTab = abaPermitida(pickInitialTab(searchParams.get("tab"), canAccessFullProject), podeVerValores);
  const { data: project, isLoading, error: projectError, refetch } = useProject(id);
  const { data: allocations = [] } = useProjectAllocations(id ?? '', false);
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const cancelarProjeto = useCancelarProjeto();

  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [cancelarAberto, setCancelarAberto] = useState(false);
  const [hideValues, setHideValues] = useHideValuesPreference();
  // Sem orçamento: a marca, a linha de base e a pendência (US-0094). Antes dos retornos: é hook.
  const linhaDeBase = useSituacaoDaLinhaDeBase(project ?? { id: id ?? "" }, podeVerValores);

  const handleUpdate = (data: CreateProjectInput, justification?: string) => {
    if (!project) return;
    updateProject.mutate(
      { id: project.id, updates: camposDaEdicaoDoProjeto(data, podeVerValores, !!project.nasceu_do_ganho), justification },
      { onSuccess: () => setEditDialogOpen(false) },
    );
  };

  const handleDelete = async () => {
    if (!project) return;
    await deleteProject.mutateAsync({ id: project.id, name: project.name, withCascade: true });
    navigate("/projetos/portfolio");
  };

  const handleArchive = async (reason: MotivoDoArquivamento, notes: string, cancelledAt: string) => {
    if (!project) return;
    await cancelarProjeto.mutateAsync({ id: project.id, reason, notes, cancelledAt });
    navigate("/projetos/portfolio");
  };

  if (authLoading || isLoading) {
    return (
      <AppLayout
        title="Carregando..."
        breadcrumbs={[homeCrumb, { label: "Carregando..." }]}
      >
        <div className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-10 w-96" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  /**
   * Falha e ausência são coisas diferentes, e a tela dizia a mesma frase para as duas.
   *
   * "Não foi encontrado" para um projeto que existe, e que a pessoa só não conseguiu
   * carregar, manda procurar no lugar errado — e apagava a única pista do que aconteceu.
   * O código do erro aparece de propósito: o DevTools é bloqueado por política nas máquinas
   * do time, então sem isto a falha não deixa rastro nenhum que dê para reportar.
   */
  if (projectError) {
    const codigo = (projectError as { code?: string }).code;
    return (
      <AppLayout
        title="Não foi possível abrir o projeto"
        breadcrumbs={[homeCrumb, { label: "Erro" }]}
      >
        <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
          <p className="text-muted-foreground">
            O projeto existe, mas os dados dele não vieram. Pode ser falta de permissão ou
            uma falha momentânea.
          </p>
          {codigo && (
            <p className="text-xs text-muted-foreground">
              Código do erro: <code className="font-mono">{codigo}</code> — mande este código
              para quem cuida do sistema.
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={() => refetch()}>Tentar de novo</Button>
            <Button variant="outline" onClick={() => navigate(homeRoute)}>
              Voltar
            </Button>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!project) {
    return (
      <AppLayout
        title="Projeto não encontrado"
        breadcrumbs={[homeCrumb, { label: "Não encontrado" }]}
      >
        <div className="flex h-64 flex-col items-center justify-center gap-4 text-center">
          <p className="text-muted-foreground">
            Você não tem acesso a este projeto, ou ele não existe mais.
          </p>
          <Button onClick={() => navigate(homeRoute)}>Voltar para Portfólio</Button>
        </div>
      </AppLayout>
    );
  }

  // Determine if project is in planning phase
  const isPlanning = project.portfolio_stage === "planning";
  const isCompleted = project.portfolio_stage === "completed";
  // Cancelado é marca (US-0095): a fase fica, e o projeto trava como o concluído.
  const isCancelled = estaCancelado(project);
  const isEncerrado = isCompleted || isCancelled;
  const isProjectManager = project.manager_id === employee?.id;
  // Mesma pergunta que a policy de `projects` UPDATE faz:
  //   has_capability('projeto:editar') AND can_manage_project(uid, id)
  // e `can_manage_project` e "gerente do projeto OU projeto:gerir-qualquer". Usar `isAdmin`
  // aqui divergia do banco: desligar `projeto:gerir-qualquer` na tela de perfis passaria a
  // negar a gravacao sem a interface esconder o botao (PUL-201, TD-0018).
  const canManageProject = isManager && (canManageAnyProject || isProjectManager);
  // Mesma pergunta que a policy de `projects` DELETE (US-0085): só o admin de projetos exclui;
  // o GP não. Com lançamento, o diálogo arquiva em vez de excluir.
  const canDeleteProject = isManager && canManageAnyProject;
  // Seguindo .harness/patterns/security.md e OWASP A01: gerente ve o tenant,
  // mas escrita no detalhe depende do projeto especifico.
  const canEdit = canManageProject && (isAdmin || !isEncerrado);
  const isReadOnly = !canManageProject || (isEncerrado && !isAdmin);
  // Gerir parcelas é de quem gere o projeto; registrar NF e recebimento também é do financeiro
  // (`conciliacao:receber`), em qualquer projeto (US-0087).
  const parcelas = acessoAsParcelas(can, canManageProject && !isReadOnly);
  // Equipe vem de project_role_allocations (ADR-0006); project.members está
  // vazio em todo projeto montado pela aba Equipe.
  const isMember = allocations.some((a) => a.employeeId === employee?.id);
  const canViewActivities =
    isAdmin || isManager || isProjectManager || isMember;
  // Mesmo alcance da policy `project_emails_select`: capacidade + relação com o projeto.
  const canViewEmails = canViewActivities && can('email-projeto:ler');
  const meetings = meetingTabAccess(can, canViewActivities, [canManageAnyProject, isProjectManager, isMember]);
  // Membro alocado sobe arquivo; pasta é só de GP/admin. Projeto encerrado
  // congela a escrita para todo mundo menos admin.
  const filesReadOnly = isEncerrado && !isAdmin;
  const canManageFolders = canManageProject && !filesReadOnly;
  const trilha = trilhaDoProjeto({
    produtoInterno: Boolean(project.is_internal_product),
    podeVerProdutos: can('produto:ler'),
  });

  // O GP do projeto ou o admin cancela o em andamento; só o admin desfaz (US-0095).
  const podeCancelar = canManageProject && emAndamento(project);
  const podeDesfazerCancelamento = isCancelled && can('projeto:reabrir');
  const showMenu = canAccessFullProject && (canEdit || canDeleteProject || podeCancelar);
  // O olho de ocultar valores vem do `AppLayout` agora — antes havia DOIS na mesma tela,
  // com máscaras diferentes e preferências que não conversavam. Só para quem vê valor (US-0087).
  const showHideValuesToggle = podeVerValores;
  // Quem não lê o financeiro vê todo valor que escapar mascarado, como com o olho fechado.
  const mascararValores = hideValues || !podeVerValores;

  const headerActions =
    showMenu || showHideValuesToggle || podeDesfazerCancelamento ? (
      <div className="flex items-center gap-2">
        {/* Concluir e reabrir no projeto, nunca pelo arrasto no quadro (US-0043). */}
        <AcoesDeEncerramentoDoProjeto project={project} podeGerir={canManageProject} />
        <NovaOportunidadeDoProjeto projeto={project} podeGerir={canManageProject} />
        {podeDesfazerCancelamento && (
          <DesfazerCancelamento
            projectId={project.id}
            projectName={project.name}
            fase={faseDoProjeto(project, format(new Date(), "yyyy-MM-dd"))}
          />
        )}
        {showHideValuesToggle && <HideValuesToggle />}
        {showMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Ações do projeto">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canEdit && (
                <DropdownMenuItem onClick={() => setEditDialogOpen(true)}>
                  <Edit className="mr-2 h-4 w-4" />
                  Editar
                </DropdownMenuItem>
              )}
              {podeCancelar && (
                <DropdownMenuItem onClick={() => setCancelarAberto(true)}>
                  <Ban className="mr-2 h-4 w-4" />
                  Marcar como cancelado
                </DropdownMenuItem>
              )}
              {(canEdit || podeCancelar) && canDeleteProject && <DropdownMenuSeparator />}
              {canDeleteProject && (
                <DropdownMenuItem
                  onClick={() => setRemoveDialogOpen(true)}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Excluir
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    ) : undefined;

  const projectDialogs = canAccessFullProject && (
    <>
      <ProjectFormDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        project={project}
        onSubmit={handleUpdate}
        isSubmitting={updateProject.isPending}
        requireJustification={isCompleted && isAdmin}
        canChangeManager={isAdmin}
        podeVerFinanceiro={financeiroNaEdicao(podeVerValores, project?.nasceu_do_ganho)}
      />
      <ProjectRemoveDialog
        open={removeDialogOpen}
        onOpenChange={setRemoveDialogOpen}
        projectId={project.id}
        projectName={project.name}
        startDate={project.start_date}
        onDelete={handleDelete}
        onArchive={handleArchive}
        isProcessing={deleteProject.isPending || cancelarProjeto.isPending}
      />
      <MarcarComoCancelado
        open={cancelarAberto}
        onOpenChange={setCancelarAberto}
        projectName={project.name}
        startDate={project.start_date}
        onArchive={handleArchive}
        isProcessing={cancelarProjeto.isPending}
      />
    </>
  );

  // Projeto em planejamento abre no planejamento guiado por checklist (US-0039). O membro da
  // equipe vê a tela dele, com o aviso de planejamento (US-0086).
  // Já em andamento sem linha de base: o sino leva ao planejamento, que fixa a linha de base sem
  // voltar a fase (US-0094, decisão 5).
  const planejaLinhaDeBase = !isPlanning && linhaDeBase.pendente && searchParams.get("tab") === ABA_DO_PLANEJAMENTO;
  if ((isPlanning || planejaLinhaDeBase) && canAccessFullProject && !isCancelled) {
    return (
      <AppLayout title={project.name} hideHeader>
        <HideValuesProvider value={mascararValores}>
          <div className="space-y-4">
            <ProjectHeader
              project={project}
              trilha={trilha}
              actions={headerActions}
              subtitle={isPlanning ? planningSinceText(project.created_at, project.start_date, new Date()) : undefined}
              extraMeta={<PlanningHeaderMeta project={project} mostrarValores={podeVerValores} />}
              semOrcamento={linhaDeBase.semOrcamento}
            />
            <ProjectPlanningView
              project={project}
              canEdit={canEdit}
              podeVerValores={podeVerValores}
              fixaLinhaDeBase={planejaLinhaDeBase}
              linhaDeBase={linhaDeBase.linhaDeBase}
              aoFixarLinhaDeBase={() => navigate(`/projects/${project.id}`)}
            />
          </div>
          {projectDialogs}
        </HideValuesProvider>
      </AppLayout>
    );
  }

  if (!canAccessFullProject && !canViewActivities) {
    return (
      <AppLayout title={project.name} hideHeader>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <p className="text-muted-foreground">
            Você não tem acesso a este projeto.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={project.name} hideHeader>
      <HideValuesProvider value={mascararValores}>
        <div className="space-y-4">
          <ProjectHeader project={project} trilha={trilha} semOrcamento={linhaDeBase.semOrcamento} />

        {isCancelled && (
          <div className="flex items-start gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm">
            <Badge variant="destructive">Cancelado</Badge>
            <div className="space-y-1">
              {project.cancellation_reason && (
                <p className="font-medium text-foreground">
                  Motivo:{" "}
                  {rotuloDoMotivo(project.cancellation_reason)}
                </p>
              )}
              {project.cancellation_notes && (
                <p className="text-muted-foreground">
                  {project.cancellation_notes}
                </p>
              )}
            </div>
          </div>
        )}

        {isReadOnly && !isCancelled && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Este projeto está concluído. Apenas administradores podem realizar
              alterações.
            </span>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          {/* Navegação estilo underline (modelo de design): sem pílula, tab
              ativa sublinhada no verde escuro da marca. As ações (ocultar
              valores / menu) ficam alinhadas à direita, na mesma linha. */}
          <div className="flex items-end justify-between gap-3 border-b border-border">
            <div className="min-w-0 flex-1 overflow-x-auto">
              <TabsList className="inline-flex h-auto w-max items-stretch gap-1 rounded-none bg-transparent p-0 text-muted-foreground">
                {canAccessFullProject && (
                  <>
                    <TabsTrigger value="overview" className={projectTabClass}>Visão Geral</TabsTrigger>
                    <TabsTrigger value="okrs" className={projectTabClass}>Objetivos</TabsTrigger>
                    <TabsTrigger value="roadmap" className={projectTabClass}>Roadmap</TabsTrigger>
                    <TabsTrigger value="team" className={projectTabClass}>Equipe</TabsTrigger>
                    {podeVerValores && (
                      <>
                        <TabsTrigger value="costs" className={projectTabClass}>Custos</TabsTrigger>
                        <TabsTrigger value="financial" className={projectTabClass}>Financeiro</TabsTrigger>
                      </>
                    )}
                    <TabsTrigger value="stakeholders" className={projectTabClass}>Stakeholders</TabsTrigger>
                  </>
                )}
                {canViewActivities && (
                  <>
                    <TabsTrigger value="activities" className={projectTabClass}>Atividades</TabsTrigger>
                    <TabsTrigger value="files" className={projectTabClass}>Arquivos</TabsTrigger>
                  </>
                )}
                {canViewEmails && (
                  <TabsTrigger value="emails" className={projectTabClass}>E-mails</TabsTrigger>
                )}
                {meetings.canView && (
                  <TabsTrigger value="reunioes" className={projectTabClass}>Reuniões</TabsTrigger>
                )}
              </TabsList>
            </div>
            {headerActions && (
              <div className="shrink-0 self-center pb-1">{headerActions}</div>
            )}
          </div>

          {canAccessFullProject && (
            <>
              <TabsContent value="overview" className="mt-6">
                <ProjectOverviewTab project={project} onNavigateToTab={setActiveTab} podeGerir={canManageProject} mostrarValores={podeVerValores} linhaDeBase={linhaDeBase} />
              </TabsContent>

              <TabsContent value="okrs" className="mt-6">
                <ProjectOKRsTab project={project} isReadOnly={isReadOnly} />
              </TabsContent>

              <TabsContent value="roadmap" className="mt-6">
                <ProjectRoadmapTab project={project} isReadOnly={isReadOnly} />
              </TabsContent>

              <TabsContent value="team" className="mt-6 min-w-0">
                <EquipeTab project={project} isReadOnly={isReadOnly} />
              </TabsContent>

              {podeVerValores && (
                <>
                  <TabsContent value="costs" className="mt-6">
                    <ProjectCostsTab
                      project={project}
                      isEditable={isPlanning && !isReadOnly}
                      canEditActuals={
                        // Em projeto concluído, só quem o banco deixa lançar: `projeto:gerir-qualquer`
                        // (US-0030, trigger guard_project_cost_entry). Os demais só leem.
                        !isPlanning &&
                        !isReadOnly &&
                        (!isCompleted || canManageAnyProject)
                      }
                    />
                  </TabsContent>

                  <TabsContent value="financial" className="mt-6">
                    <ProjectFinancialTab
                      project={project}
                      isReadOnly={isReadOnly}
                      canManageInstallments={parcelas.gerir}
                      canRegisterInstallments={parcelas.registrar}
                      onNavigateToTab={setActiveTab}
                    />
                  </TabsContent>
                </>
              )}

              <TabsContent value="stakeholders" className="mt-6">
                <ProjectStakeholdersTab
                  project={project}
                  isReadOnly={isReadOnly}
                />
              </TabsContent>
            </>
          )}

          {canViewActivities && (
			  <>
				<TabsContent value="activities" className="mt-6">
				  <ProjectActivitiesTab project={project} isReadOnly={isReadOnly} />
				</TabsContent>
				<TabsContent value="files" className="mt-6">
				  <ProjectFilesTab
					projectId={project.id}
					canManageFolders={canManageFolders}
					isReadOnly={filesReadOnly}
				  />
				</TabsContent>
			  </>
          )}

          {canViewEmails && (
            <TabsContent value="emails" className="mt-6">
              <ProjectEmailsTab projectId={project.id} canManageProject={canManageProject} />
            </TabsContent>
          )}

          {meetings.canView && (
            <TabsContent value="reunioes" className="mt-6">
              <ProjectMeetingsTab
                projectId={project.id}
                canRequest={meetings.canRequest}
                canManageProject={meetings.canRemove}
              />
            </TabsContent>
          )}
        </Tabs>
      </div>

      {projectDialogs}
      </HideValuesProvider>
    </AppLayout>
  );
}

/**
 * `/projects/:id` — e `/my-projects/:id`, que redireciona para cá (US-0086). Quem administra ou
 * edita projetos vê a tela completa; quem está alocado sem gerenciar, a tela do membro: as mesmas
 * abas de leitura, sem horas dos colegas e sem nenhum dado financeiro.
 */
export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const { can, loading } = useAuth();
  // Só decide depois das capacidades: antes disso, nenhuma leitura do projeto sai — a completa
  // pediria custo para quem vai ver a tela do membro.
  if (loading) return <CarregandoProjeto />;
  // Sem editar projeto, gerir perfis nem ler o financeiro: a tela do membro (US-0086, US-0087).
  if (telaDoProjeto(can) === TelaDoProjeto.DO_MEMBRO && id) return <ProjetoVistoPeloMembro projectId={id} />;
  return <ProjetoCompleto />;
}
