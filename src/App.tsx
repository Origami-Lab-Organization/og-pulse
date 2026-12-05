import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import RoleProtectedRoute from "@/components/auth/RoleProtectedRoute";
import RootEntry from "@/components/auth/RootEntry";
import Index from "./pages/Index";
import Ajuda from "./pages/Ajuda";
import PlatformUsage from "./pages/PlatformUsage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ChangePassword from "./pages/ChangePassword";
import PrimeiroAcesso from "./pages/PrimeiroAcesso";
import ReenviarPrimeiroAcesso from "./pages/ReenviarPrimeiroAcesso";
import { OnboardingProvider } from "@/components/onboarding/OnboardingProvider";
import { CARTEIRA_OU_PROSPECCAO, ROTA_DA_CARTEIRA } from "@/lib/carteira.constants";
import { ROTA_DAS_OPORTUNIDADES } from "@/lib/prospecting/rotas";
import { RedirecionaParaOportunidades } from "@/components/layout/RedirecionaParaOportunidades";
import ClientDetail from "./pages/ClientDetail";
import ClientFormPage from "./pages/ClientFormPage";
import NotFound from "./pages/NotFound";
import PublicContent from "./pages/PublicContent";
import PublicGuides from "./pages/PublicGuides";
import JobApplication from "./pages/JobApplication";
import ProjectDetail from "./pages/ProjectDetail";
import AdminPerfis from "./pages/AdminPerfis";
import AdminExcecoes from "./pages/AdminExcecoes";
import AdminPrecos from "./pages/AdminPrecos";
import AdminFinanceiro from "./pages/AdminFinanceiro";
import AdminEncargos from "./pages/AdminEncargos";
import AdminFeriados from "./pages/AdminFeriados";
import AdminCentrosCusto from "./pages/AdminCentrosCusto";
import AdminAtividades from "./pages/AdminAtividades";
import ConfiguracoesAlertas from "./pages/ConfiguracoesAlertas";
import AdminIntegracoes from "./pages/AdminIntegracoes";
import ConfiguracoesVisaoGeral from "./pages/ConfiguracoesVisaoGeral";
import MinhaConta from "./pages/MinhaConta";
import ConfiguracoesEmpresa from "./pages/ConfiguracoesEmpresa";
import { RedirecionaAdminParaConfiguracoes } from "./components/layout/RedirecionaAdminParaConfiguracoes";
import ContaAzulRetorno from "./pages/ContaAzulRetorno";
import FinanceiroConciliacao from "./pages/FinanceiroConciliacao";
import FinanceiroImpostos from "./pages/FinanceiroImpostos";
import ConfiguracoesImpostos from "./pages/ConfiguracoesImpostos";
import AnaliseHorasPorProjeto from "./pages/AnaliseHorasPorProjeto";
import AuditoriaHoras from "./pages/AuditoriaHoras";
import BudgetForm from "./pages/BudgetForm";
import BudgetDetail from "./pages/BudgetDetail";
import Suppliers from "./pages/Suppliers";
import Prospeccao from "./pages/Prospeccao";
import ProspeccaoEmpresas from "./pages/ProspeccaoEmpresas";
import EmpresaPage from "./pages/EmpresaPage";
import ProspeccaoContatos from "./pages/ProspeccaoContatos";
import ProspeccaoMetricas from "./pages/ProspeccaoMetricas";
import Portfolio from "./pages/Portfolio";
import Produtos from "./pages/Produtos";
import AlocacaoPage from "./pages/AlocacaoPage";
import MinhaEquipeAlocacaoPage from "./pages/MinhaEquipeAlocacaoPage";
import AnaliseHorasNaoLancadas from "./pages/AnaliseHorasNaoLancadas";
import EmployeeTimesheetPage from "./pages/EmployeeTimesheetPage";
import EmployeeAllocationDetailPage from "./pages/EmployeeAllocationDetailPage";
import Analytics from "./pages/Analytics";
import PayrollAnalysis from "./pages/PayrollAnalysis";
import CostPerHourAnalysis from "./pages/CostPerHourAnalysis";
import MyTimesheet from "./pages/MyTimesheet";
import MinhaAgenda from "./pages/MinhaAgenda";
import MeusEmails from "./pages/MeusEmails";
import Jornada from "./pages/Jornada";
import JornadaConfiguracoes from "./pages/JornadaConfiguracoes";
import JornadaAprovacoes from "./pages/JornadaAprovacoes";
import JornadaRelatorios from "./pages/JornadaRelatorios";
import JornadaAuditoria from "./pages/JornadaAuditoria";
import Welcome from "./pages/Welcome";
import TesteEncerrado from "./pages/TesteEncerrado";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import TerminatedEmployees from "./pages/TerminatedEmployees";
import Candidates from "./pages/Candidates";
import Services from "./pages/Services";
import ServiceLineDetail from "./pages/ServiceLineDetail";
import Inbox from "./pages/Inbox";
import JobOpenings from "./pages/JobOpenings";
import JobApplicationVaga from "./pages/JobApplicationVaga";
import Strategy from "./pages/Strategy";
import MyKanban from "./pages/MyKanban";
import BenefitsAndTools from "./pages/BenefitsAndTools";
import EmployeeDetail from "./pages/EmployeeDetail";
import EmployeeCreate from "./pages/EmployeeCreate";
import MyVacation from "./pages/MyVacation";
import VacationManagement from "./pages/VacationManagement";
import Dashboard from "./pages/Dashboard";
import SiteUnderConstruction from "./pages/SiteUnderConstruction";
import { PwaRouteGuard } from "@/components/pwa/PwaRouteGuard";
import { PushNavigationListener } from "@/components/pwa/PushNavigationListener";
import { InstallPwaBanner } from "@/components/pwa/InstallPwaBanner";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 2 * 60 * 1000 } },
});

function RedirectAlocacaoEmployee() {
  const { employeeId } = useParams();
  return <Navigate to={`/projetos/alocacoes/${employeeId}`} replace />;
}

// Uma tela só para o projeto (US-0086): o link antigo do membro (sino, favoritos) leva ao
// mesmo `/projects/:id`, com a aba pedida.
function RedirectMeuProjeto() {
  const { id } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/projects/${id}${search}`} replace />;
}

function RedirectAlocacaoPessoa() {
  const { employeeId } = useParams();
  return <Navigate to={`/projetos/alocacoes/pessoa/${employeeId}`} replace />;
}

// O catálogo saiu de Cadastros e virou uma tela de Configurações; `/comercial/servicos`
// continua respondendo porque link salvo e favorito não sabem que o menu mudou.
function RedirectLinhaServico() {
  const { lineId } = useParams();
  return <Navigate to={`/configuracoes/servicos?linha=${encodeURIComponent(lineId ?? '')}`} replace />;
}

/**
 * Destino da raiz "/". No domínio institucional exibe a página pública
 * "Em construção" apenas para visitantes não autenticados; quem já está
 * logado (ex.: após login) segue o HomeRedirect para o dashboard do seu
 * nível. Nos demais domínios mantém sempre o fluxo autenticado.
 */
// RootEntry mora em src/components/auth/RootEntry.tsx: visitante vê a landing
// pública; quem tem sessão segue para a home do seu perfil.

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="light" storageKey="origami-pulse-theme">
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <OnboardingProvider>
              <InstallPwaBanner />
              <PushNavigationListener />
              <PwaRouteGuard>
                <Routes>
              <Route path="/em-construcao" element={<SiteUnderConstruction />} />
              <Route path="/landing" element={<Navigate to="/" replace />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/esqueci-minha-senha" element={<ForgotPassword />} />
              {/* Reenvio do convite de primeiro acesso — público (FUNC-J1) */}
              <Route path="/reenviar-primeiro-acesso" element={<ReenviarPrimeiroAcesso />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/boas-vindas" element={<Welcome />} />
              {/* Confirmação de e-mail do autocadastro e fim do período de teste (PUL-227 / PUL-228) */}
              <Route path="/confirme-seu-email" element={<Welcome />} />
              <Route path="/teste-encerrado" element={<TesteEncerrado />} />
              <Route path="/termos" element={<Terms />} />
              <Route path="/privacidade" element={<Privacy />} />
              {/* Hub das páginas de conteúdo (PUL-242). Antes de `/:slug`. */}
              <Route path="/guias" element={<PublicGuides />} />
              {/* Primeiro acesso — troca de senha obrigatória do convite (FUNC-J1) */}
              <Route
                path="/primeiro-acesso"
                element={
                  <ProtectedRoute>
                    <PrimeiroAcesso />
                  </ProtectedRoute>
                }
              />
              {/* Troca voluntária de senha (acionada pelo menu do usuário) */}
              <Route
                path="/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePassword />
                  </ProtectedRoute>
                }
              />
              {/* Raiz: visitante vê a landing; quem tem sessão vai para /dashboard */}
              <Route path="/" element={<RootEntry />} />
              <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              {/* O dashboard do admin saiu (21/10/2026): todo mundo vê o mesmo. O endereço
                  antigo segue vivo para favorito e link salvo. */}
              <Route path="/admin-dashboard" element={<Navigate to="/dashboard" replace />} />
              {/* Ajuda é para todo mundo autenticado: o conteúdo já se filtra por
                  capacidade dentro da própria tela (ADR-0027). */}
              <Route path="/ajuda" element={<ProtectedRoute><Ajuda /></ProtectedRoute>} />
              <Route path="/inbox" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
              <Route path="/minha-agenda" element={<ProtectedRoute><MinhaAgenda /></ProtectedRoute>} />
              <Route path="/meus-emails" element={<ProtectedRoute><MeusEmails /></ProtectedRoute>} />
              {/* My Timesheet - all authenticated users */}
              <Route 
                path="/my-timesheet" 
                element={
                  <ProtectedRoute>
                    <MyTimesheet />
                  </ProtectedRoute>
                } 
              />
              {/* Minhas Férias - all authenticated users */}
              <Route
                path="/minhas-ferias"
                element={
                  <ProtectedRoute>
                    <MyVacation />
                  </ProtectedRoute>
                }
              />
              {/* Jornada - registro de ponto, todos os autenticados */}
              <Route
                path="/jornada"
                element={
                  <ProtectedRoute>
                    <Jornada />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/jornada/configuracoes"
                element={
                  <RoleProtectedRoute requireCapability="ponto:configurar">
                    <JornadaConfiguracoes />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/jornada/aprovacoes"
                element={
                  <RoleProtectedRoute requireCapability="ponto:aprovar">
                    <JornadaAprovacoes />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/jornada/relatorios"
                element={
                  <RoleProtectedRoute requireCapability="ponto:ler-relatorio">
                    <JornadaRelatorios />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/jornada/auditoria"
                element={
                  <RoleProtectedRoute requireCapability="ponto:auditar">
                    <JornadaAuditoria />
                  </RoleProtectedRoute>
                }
              />
              {/* Management routes - Manager or Admin */}
              <Route
                path="/employees"
                element={
                  <RoleProtectedRoute requireCapability="pessoa:ler-ficha-completa">
                    <Index />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/employees/new"
                element={
                  <RoleProtectedRoute requireCapability="pessoa:editar">
                    <EmployeeCreate />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/employees/:id"
                element={
                  <RoleProtectedRoute requireCapability="pessoa:ler-ficha-completa">
                    <EmployeeDetail />
                  </RoleProtectedRoute>
                }
              />
              {/* US-0049: a página Clientes saiu; a carteira é a aba Clientes de Empresas. */}
              <Route path="/clients" element={<Navigate to={ROTA_DA_CARTEIRA} replace />} />
              <Route path="/clients/new" element={<Navigate to={ROTA_DA_CARTEIRA} replace />} />
              <Route
                path="/clients/:id/edit"
                element={
                  <RoleProtectedRoute requireCapability="prospeccao:editar">
                    <ClientFormPage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/clients/:id"
                element={
                  <RoleProtectedRoute requireCapability={CARTEIRA_OU_PROSPECCAO}>
                    <ClientDetail />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/suppliers"
                element={
                  <RoleProtectedRoute requireCapability="catalogo:editar">
                    <Suppliers />
                  </RoleProtectedRoute>
                } 
              />
              {/* Projetos. O Portfólio abre para quem lê projetos (US-0089): sem `portfolio:ler`,
                  só os projetos de que a pessoa faz parte; sem `financeiro:ler`, sem valores. */}
              <Route
                path="/projetos/portfolio"
                element={
                  <RoleProtectedRoute requireCapability="projeto:ler">
                    <Portfolio />
                  </RoleProtectedRoute>
                }
              />
              {/* Produtos internos (ADR-0049): projetos que a casa constrói para si. */}
              <Route
                path="/projetos/produtos"
                element={
                  <RoleProtectedRoute requireCapability="produto:ler">
                    <Produtos />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/projects/:id"
                element={
                  <ProtectedRoute>
                    <ProjectDetail />
                  </ProtectedRoute>
                }
              />
              {/* Análises */}
              <Route
                path="/analises/meu-time"
                element={
                  <RoleProtectedRoute requireCapability="timesheet-terceiro:ler">
                    <MinhaEquipeAlocacaoPage />
                  </RoleProtectedRoute>
                }
              />
              {/* Quem pode ler hora de terceiro pode ver quem não lançou: é a mesma
                  pergunta, do outro lado (PUL-182). */}
              <Route
                path="/analises/horas-nao-lancadas"
                element={
                  <RoleProtectedRoute requireCapability="timesheet-terceiro:ler">
                    <AnaliseHorasNaoLancadas />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/analises/horas-por-projeto"
                element={
                  <RoleProtectedRoute requireCapability="timesheet-terceiro:ler">
                    <AnaliseHorasPorProjeto />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/projetos/alocacoes"
                element={
                  <RoleProtectedRoute requireCapability="alocacao:ler">
                    <AlocacaoPage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/projetos/alocacoes/pessoa/:employeeId"
                element={
                  <RoleProtectedRoute requireCapability="alocacao:ler">
                    <EmployeeAllocationDetailPage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/projetos/alocacoes/:employeeId"
                element={
                  <RoleProtectedRoute requireCapability="alocacao:ler">
                    <EmployeeTimesheetPage />
                  </RoleProtectedRoute>
                }
              />
              {/* Operação do produto, não do cliente: única tela que lê outros tenants,
                  atrás de `plataforma:ler-uso` aqui e da guarda da RPC no banco (ADR-0033). */}
              <Route
                path="/uso"
                element={
                  <RoleProtectedRoute requireCapability="plataforma:ler-uso">
                    <PlatformUsage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/analises/financeiro"
                element={
                  <RoleProtectedRoute requireCapability="financeiro:ler">
                    <Analytics />
                  </RoleProtectedRoute>
                }
              />
              {/* As métricas comerciais passaram a ser Comercial › Métricas (29/09/2026). */}
              <Route
                path="/analises/comercial"
                element={<Navigate to="/comercial/metricas" replace />}
              />
              <Route
                path="/analises/folha-pagamento"
                element={
                  <RoleProtectedRoute requireCapability="folha:ler">
                    <PayrollAnalysis />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/analises/custo-hora"
                element={
                  <RoleProtectedRoute requireCapability="custo-hora:ler-relatorio">
                    <CostPerHourAnalysis />
                  </RoleProtectedRoute>
                }
              />
              {/* Auditoria aberta pelo rateio da Custo x Hora: só horas, sem custo — mesma
                  capacidade de Horas por projeto; corrigir pede timesheet-terceiro:editar. */}
              <Route
                path="/analises/custo-hora/auditoria/:employeeId"
                element={
                  <RoleProtectedRoute requireCapability="timesheet-terceiro:ler">
                    <AuditoriaHoras />
                  </RoleProtectedRoute>
                }
              />
              {/* O quadro comercial é Oportunidades (US-0100): os endereços antigos levam a ele, e
                  `/comercial/prospeccao` mantém a query, para o link já enviado abrir a ficha. */}
              <Route path="/pipeline" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route path="/pipeline/archived" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route path="/comercial/prospeccao" element={<RedirecionaParaOportunidades />} />
              {/* Literal de propósito: scripts/check-app-routes.mjs só lê path="..." (igual a ROTA_DAS_OPORTUNIDADES). */}
              <Route
                path="/comercial/oportunidades"
                element={
                  <RoleProtectedRoute requireCapability="prospeccao:ler">
                    <Prospeccao />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/comercial/empresas"
                element={
                  <RoleProtectedRoute requireCapability={CARTEIRA_OU_PROSPECCAO}>
                    <ProspeccaoEmpresas />
                  </RoleProtectedRoute>
                }
              />
              {/* US-0053: a página da empresa, aberta pelas listas e pelo Pipeline. */}
              <Route
                path="/comercial/empresas/:cnpj"
                element={
                  <RoleProtectedRoute requireCapability="prospeccao:ler">
                    <EmpresaPage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/comercial/contatos"
                element={
                  <RoleProtectedRoute requireCapability="prospeccao:ler">
                    <ProspeccaoContatos />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/comercial/metricas"
                element={
                  <RoleProtectedRoute requireCapability="prospeccao:ler">
                    <ProspeccaoMetricas />
                  </RoleProtectedRoute>
                }
              />
              <Route path="/comercial/servicos" element={<Navigate to="/configuracoes/servicos" replace />} />
              <Route path="/comercial/servicos/:lineId" element={<RedirectLinhaServico />} />
              {/* Backward compat redirects */}
              <Route path="/crm" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route path="/crm/archived" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route path="/portfolio" element={<Navigate to="/projetos/portfolio" replace />} />
              {/* Portfólio mudou para /projetos/portfolio (US-0048); /projetos continua abrindo ele. */}
              <Route path="/projetos" element={<Navigate to="/projetos/portfolio" replace />} />
              <Route path="/alocacao" element={<Navigate to="/projetos/alocacoes" replace />} />
              <Route path="/analises/alocacoes" element={<Navigate to="/projetos/alocacoes" replace />} />
              <Route path="/analises/alocacoes/pessoa/:employeeId" element={<RedirectAlocacaoPessoa />} />
              <Route path="/analises/alocacoes/:employeeId" element={<RedirectAlocacaoEmployee />} />
              <Route path="/alocacao/:employeeId" element={<RedirectAlocacaoEmployee />} />
              <Route path="/analytics" element={<Navigate to="/analises/financeiro" replace />} />
              <Route path="/comercial" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route path="/budgets" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />
              <Route 
                path="/budgets/new" 
                element={
                  <RoleProtectedRoute requireCapability="orcamento:editar">
                    <BudgetForm />
                  </RoleProtectedRoute>
                } 
              />
              <Route 
                path="/budgets/:id" 
                element={
                  <RoleProtectedRoute requireCapability="orcamento:ler">
                    <BudgetDetail />
                  </RoleProtectedRoute>
                } 
              />
              <Route 
                path="/budgets/:id/edit" 
                element={
                  <RoleProtectedRoute requireCapability="orcamento:editar">
                    <BudgetForm />
                  </RoleProtectedRoute>
                } 
              />
              {/* Configurações em página própria (US-0065, ADR-0058): saíram do menu lateral e
                  entram pelo avatar. Cada tela exige a mesma capacidade que exigia em /admin. */}
              <Route
                path="/configuracoes"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <ConfiguracoesVisaoGeral />
                  </RoleProtectedRoute>
                }
              />
              <Route path="/configuracoes/minha-conta" element={<ProtectedRoute><MinhaConta /></ProtectedRoute>} />
              <Route
                path="/configuracoes/empresa"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <ConfiguracoesEmpresa />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/perfis"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminPerfis />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/excecoes"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminExcecoes />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/servicos"
                element={
                  <RoleProtectedRoute requireCapability="catalogo:editar">
                    <Services />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/servicos/:lineId"
                element={
                  <RoleProtectedRoute requireCapability="catalogo:editar">
                    <ServiceLineDetail />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/precos"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminPrecos />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/financeiro"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminFinanceiro />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/impostos"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <ConfiguracoesImpostos />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/encargos"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminEncargos />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/feriados"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminFeriados />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/centros-de-custo"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminCentrosCusto />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/atividades"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <AdminAtividades />
                  </RoleProtectedRoute>
                }
              />
              <Route path="/configuracoes/lembretes" element={<Navigate to="/configuracoes/alertas" replace />} />
              <Route
                path="/configuracoes/alertas"
                element={
                  <RoleProtectedRoute requireCapability="configuracao:editar">
                    <ConfiguracoesAlertas />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/configuracoes/integracoes"
                element={
                  <RoleProtectedRoute requireCapability="integracoes:gerir">
                    <AdminIntegracoes />
                  </RoleProtectedRoute>
                }
              />
              {/* Links salvos e favoritos do endereço antigo levam ao novo. */}
              <Route path="/admin/*" element={<RedirecionaAdminParaConfiguracoes />} />
              <Route path="/financeiro" element={<Navigate to="/financeiro/conciliacao" replace />} />
              <Route
                path="/financeiro/conciliacao"
                element={
                  <RoleProtectedRoute requireCapability={['conciliacao:receber', 'conciliacao:pagar']}>
                    <FinanceiroConciliacao />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/financeiro/impostos"
                element={
                  <RoleProtectedRoute requireCapability="financeiro:ler">
                    <FinanceiroImpostos />
                  </RoleProtectedRoute>
                }
              />
              {/* URL de retorno cadastrada no app do Conta Azul (ADR-0044): não mudar sem atualizar lá. */}
              <Route
                path="/admin/integracoes/conta-azul/retorno"
                element={
                  <RoleProtectedRoute requireCapability="integracoes:gerir">
                    <ContaAzulRetorno />
                  </RoleProtectedRoute>
                }
              />
              <Route 
                path="/rh/funcionarios-desligados" 
                element={
                  <RoleProtectedRoute requireCapability="desligamento:executar">
                    <TerminatedEmployees />
                  </RoleProtectedRoute>
                } 
              />
              <Route
                path="/rh/desligamentos"
                element={
                  <RoleProtectedRoute requireCapability="desligamento:executar">
                    <TerminatedEmployees />
                  </RoleProtectedRoute>
                }
              />
              <Route path="/my-kanban" element={<ProtectedRoute><MyKanban /></ProtectedRoute>} />
              {/* Meus Projetos virou o Portfólio (US-0089); o projeto continua em /projects/:id (US-0086). */}
              <Route path="/my-projects" element={<Navigate to="/projetos/portfolio" replace />} />
              <Route path="/my-projects/:id" element={<RedirectMeuProjeto />} />
              <Route path="/rh/candidatos" element={<RoleProtectedRoute requireCapability="candidatura:ler"><Candidates /></RoleProtectedRoute>} />
              <Route path="/rh/vagas" element={<RoleProtectedRoute requireCapability="vaga:editar"><JobOpenings /></RoleProtectedRoute>} />
              <Route path="/trabalhe-conosco/:tenantId" element={<JobApplication />} />
              <Route path="/trabalhe-conosco/:tenantId/:vagaId" element={<JobApplicationVaga />} />
              <Route path="/estrategia" element={<RoleProtectedRoute requireCapability="iniciativa:editar"><Strategy /></RoleProtectedRoute>} />
              <Route path="/rh/ferramentas-beneficios" element={<RoleProtectedRoute requireCapability="configuracao:editar"><BenefitsAndTools /></RoleProtectedRoute>} />
              <Route path="/rh/ferias" element={<RoleProtectedRoute requireCapability="ferias:gerir"><VacationManagement /></RoleProtectedRoute>} />
              {/* Páginas públicas de conteúdo (SEO/GEO, PUL-242): um segmento, resolvido por
                  src/landing/pages.ts; slug desconhecido cai em NotFound. Estáticas via prerender. */}
              <Route path="/:slug" element={<PublicContent />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
                </Routes>
              </PwaRouteGuard>
            </OnboardingProvider>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
