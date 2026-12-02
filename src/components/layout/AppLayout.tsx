import { ReactNode, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { ConfiguracoesSidebar } from './ConfiguracoesSidebar';
import { AppFooter } from './AppFooter';
import { GuidedTour } from '@/components/onboarding/GuidedTour';
import { ConfiguracaoInicial } from '@/components/configuracoes/inicial/ConfiguracaoInicialDialog';
import { OwnerGuide } from '@/components/onboarding/OwnerGuide';
import { OnboardingBanner } from '@/components/onboarding/OnboardingBanner';
import { AppHeader } from '@/components/layout/AppHeader';
import { AcoesDaPagina, ProvedorDasAcoesDaPagina, ReservaDasAcoes } from '@/components/layout/AcoesDaPagina';
import { ProductNews } from '@/components/product-news/ProductNews';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { CapabilitiesUnavailableBanner } from '@/components/access/CapabilitiesUnavailableBanner';
import { SidebarProvider, SidebarInset, useSidebar } from '@/components/ui/sidebar';
import { HideValuesToggle } from '@/components/layout/HideValuesToggle';
import { HideValuesProvider, useHideValuesPreference } from '@/contexts/HideValuesContext';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';

// The shadcn SidebarProvider writes this cookie on every state change but never reads it.
// Reading it here persists the collapsed/expanded state across page navigations.
function getSidebarDefaultOpen(): boolean {
  const match = document.cookie.split('; ').find((row) => row.startsWith('sidebar:state='));
  return match ? match.split('=')[1] === 'true' : true;
}

const RECOLHIDO = 'collapsed';

/**
 * Botão de recolher o menu, na borda dele. `fixed` (23/11/2026): era `absolute` dentro do
 * conteúdo, então subia com a rolagem e, com a página rolada para o lado, passava por cima do
 * menu. Agora acompanha a largura do menu — aberto (`--sidebar-width`) ou só com ícones
 * (`--sidebar-width-icon`) — e fica sempre no mesmo lugar da tela.
 */
function DesktopSidebarToggle() {
  const { state, toggleSidebar } = useSidebar();
  const recolhido = state === RECOLHIDO;
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={recolhido ? 'Expandir menu' : 'Recolher menu'}
      title={recolhido ? 'Expandir menu' : 'Recolher menu'}
      style={{ left: recolhido ? 'var(--sidebar-width-icon)' : 'var(--sidebar-width)' }}
      className="hidden md:flex fixed top-12 -translate-x-1/2 -translate-y-1/2 z-50
                 h-6 w-6 rounded-full border border-border bg-background shadow-sm
                 items-center justify-center
                 text-muted-foreground hover:text-foreground hover:border-foreground/30
                 transition-[left,color,border-color] duration-200 ease-linear
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {state === 'collapsed'
        ? <ChevronRight className="h-3 w-3" />
        : <ChevronLeft className="h-3 w-3" />
      }
    </button>
  );
}

interface AppLayoutProps {
  children: ReactNode;
  title: string;
  description?: string;
  breadcrumbs?: { label: string; href?: string }[];
  /** Trilha na barra do topo, no lugar do título (US-0053). */
  trail?: ReactNode;
  actions?: ReactNode;
  hideHeader?: boolean;
  /**
   * A página mostra dinheiro. Liga o olho de ocultar valores no cabeçalho.
   *
   * É declaração da página, e não algo que o layout adivinha: só quem monta a tela sabe se
   * ela tem valor monetário. Sem isto o olho apareceria no Timesheet e na Ajuda, oferecendo
   * esconder o que não existe.
   */
  financialValues?: boolean;
  /**
   * A página ocupa exatamente a altura da janela: cabeçalho e rodapé ficam no lugar e o
   * conteúdo se estica no espaço que sobra. Para quadros kanban, que rolam só DENTRO das
   * colunas — com altura em `calc(100vh - Npx)`, qualquer banner ou descrição que quebre
   * linha empurra a página e a janela inteira passa a rolar. A página NUNCA rola na vertical
   * (02/10/2026): o conteúdo tem que encolher no espaço que sobra e rolar por dentro, como as
   * colunas do kanban.
   */
  fillViewport?: boolean;
}

/** Olho de ocultar valores (telas financeiras) seguido das ações da página. */
function pageActions(financialValues: boolean, actions: ReactNode): ReactNode {
  if (!financialValues && !actions) return null;
  return (
    <>
      {financialValues && <HideValuesToggle />}
      {actions}
    </>
  );
}

/**
 * Título, descrição e ações da página moram na barra do topo, sem bloco de cabeçalho
 * próprio — a altura vai toda para o conteúdo (21/10/2026). No celular a barra não
 * comporta botões, então as ações descem para a primeira linha do conteúdo.
 */
function cabecalhoCompleto(props: AppLayoutProps, isMobile: boolean) {
  const { title, description, actions, trail, financialValues = false } = props;
  const allActions = pageActions(financialValues, actions);
  return {
    page: { title, description, trail, actions: isMobile ? null : allActions },
    contentActions: isMobile ? allActions : null,
    acoesNaTela: null,
  };
}

/**
 * Nas Configurações (Victor, 02/12/2026) o topo leva só o título e a trilha. As ações vão, como as
 * de `AcoesDaPagina`, para a direita da primeira linha da tela. O olho de ocultar valores fica no
 * topo; no celular, onde a barra não comporta botões, desce junto com as ações.
 */
function cabecalhoSoComTitulo(props: AppLayoutProps, isMobile: boolean) {
  const { title, trail, actions, financialValues = false } = props;
  const olho = financialValues ? <HideValuesToggle /> : null;
  return {
    page: { title, trail, actions: isMobile ? null : olho },
    contentActions: null,
    acoesNaTela: isMobile ? pageActions(financialValues, actions) : actions,
  };
}

function usePageHeader(props: AppLayoutProps, emConfiguracoes: boolean) {
  const isMobile = useIsMobile();
  if (props.hideHeader) return { page: undefined, contentActions: null, acoesNaTela: null };
  return emConfiguracoes ? cabecalhoSoComTitulo(props, isMobile) : cabecalhoCompleto(props, isMobile);
}

export function AppLayout(props: AppLayoutProps) {
  const { children, fillViewport = false } = props;
  // Nas Configurações, a tela não leva frase de descrição na barra (US-0069): a UI tem de
  // bastar. As páginas antigas continuam passando `description`, e aqui ela é descartada.
  const emConfiguracoes = useLocation().pathname.startsWith('/configuracoes');
  const { page, contentActions, acoesNaTela } = usePageHeader(props, emConfiguracoes);
  // O provider mora aqui para a página não precisar refazer a fiação: qualquer tela pode
  // chamar `useMaskedCurrency()` e reagir ao olho, tenha ou não o botão no cabeçalho.
  const [hideValues] = useHideValuesPreference();
  useDocumentoSemRolagem(fillViewport);
  // Em `/configuracoes` o menu ao lado é o das Configurações (US-0065, ADR-0058). Assim
  // nenhuma página precisa saber em que moldura está.

  return (
    <SidebarProvider defaultOpen={getSidebarDefaultOpen()}>
      {emConfiguracoes ? <ConfiguracoesSidebar /> : <AppSidebar />}
      {/* `min-w-0`: sem ele o container cresce até a largura mínima do conteúdo (as 8 colunas do
          kanban, 1800px) e a página inteira fica mais larga que a janela — o cabeçalho sai da
          tela e o documento rola solto. Medido no Chromium em 02/10/2026. */}
      {/* `min-w-0` sempre (23/11/2026): conteúdo mais largo que a janela rola dentro do <main>,
          em vez de alargar a página e escorregá-la para baixo do menu fixo. */}
      <SidebarInset className={cn('relative min-w-0', fillViewport && 'h-svh overflow-hidden')}>
        <DesktopSidebarToggle />

        <AppHeader page={page} />

        <OfflineBanner />
        <CapabilitiesUnavailableBanner />

        {/* Main Content */}
        <main className={cn('flex-1 min-w-0', fillViewport ? 'flex min-h-0 flex-col overflow-hidden' : 'overflow-auto')}>
          <div className={cn('py-4 px-4 sm:py-6 sm:px-6 max-w-full', fillViewport && 'flex min-h-0 flex-1 flex-col')}>
            <OnboardingBanner />
            {contentActions && (
              <div className="mb-4 flex flex-wrap items-center gap-2">{contentActions}</div>
            )}
            <ProvedorDasAcoesDaPagina>
              {/* Reserva das ações (`AcoesDaPagina`): só para tela sem encaixe na primeira linha. */}
              <ReservaDasAcoes className="mb-4" />
              {acoesNaTela && <AcoesDaPagina>{acoesNaTela}</AcoesDaPagina>}
              {/* Sem `key` de remontagem: quem faz a tela reagir é o contexto, então alternar o
                  olho não perde aba aberta, rolagem nem filtro preenchido. */}
              <HideValuesProvider value={hideValues}>{children}</HideValuesProvider>
            </ProvedorDasAcoesDaPagina>
          </div>
        </main>
        <AppFooter />
        {/* Fora do <main> de propósito: são `fixed` e não devem rolar com o conteúdo.
            O tour APRESENTA a casa na primeira entrada; o guia ACOMPANHA a montagem depois.
            Convivem porque respondem perguntas diferentes (PUL-251 e PUL-250). */}
        {/* Conta nova: a configuração inicial vem antes do tour (US-0067). */}
        <ConfiguracaoInicial />
        <GuidedTour />
        <OwnerGuide />
        {/* Anúncio de entrega nova (ADR-0048): espera o tour e qualquer diálogo aberto. */}
        <ProductNews />
      </SidebarInset>
    </SidebarProvider>
  );
}

/**
 * Página de altura fixa: o documento não rola, nem por algo fora do layout (banner, portal,
 * elemento que sobre no fim do body). Quem rola é o conteúdo, por dentro. Restaura ao sair.
 */
function useDocumentoSemRolagem(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    const raiz = document.documentElement;
    const antes = raiz.style.overflow;
    raiz.style.overflow = 'hidden';
    return () => {
      raiz.style.overflow = antes;
    };
  }, [ativo]);
}
