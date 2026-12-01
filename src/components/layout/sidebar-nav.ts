import { CARTEIRA_OU_PROSPECCAO } from '@/lib/carteira.constants';
import {
  BarChart3,
  Bell,
  CircleHelp,
  Landmark,
  FolderKanban,
  FolderOpen,
  Kanban,
  CalendarDays,
  LayoutDashboard,
  LayoutGrid,
  Plug,
  ShieldCheck,
  Tag,
  Timer,
  UserRound,
  Building2,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { CapabilityRequirement } from '@/lib/access/capabilities';

/**
 * Menu lateral: cada item aponta para a capacidade cujo conjunto de papéis reproduz o
 * acesso que a rota já tinha (dia 1 = dia 0, ADR-0027). Mudar quem vê um item é ligar ou
 * desligar a capacidade no perfil — não é editar este arquivo. A rota correspondente exige
 * a mesma capacidade em `App.tsx`; a policy de RLS é a barreira de verdade.
 */
export type NavChild = {
  title: string;
  url: string;
  requiresCapability?: CapabilityRequirement;
};

export type LinkItem = {
  kind: 'link';
  title: string;
  url: string;
  icon: LucideIcon;
  requiresCapability?: CapabilityRequirement;
  /**
   * Esconde de quem TEM a capacidade. Serve ao par de entradas que se excluem: "Meus
   * Projetos" para quem já vê o Portfólio. É identidade de tela, não permissão.
   */
  hiddenWhenCan?: CapabilityRequirement;
  /** Só aparece rodando local (`npm run dev`) — escondido em produção sem remover o código. */
  devOnly?: boolean;
};

export type GroupItem = {
  kind: 'group';
  title: string;
  url: string;
  icon: LucideIcon;
  /** Só aparece rodando local (`npm run dev`) — escondido em produção sem remover o código. */
  devOnly?: boolean;
  /**
   * Já abre aberto na primeira carga, fora da própria rota. Só para o grupo do dia a dia:
   * o Timesheet não pode ficar um clique mais fundo do que estava antes de virar filho.
   */
  defaultOpen?: boolean;
  /** O grupo aparece quando alguma filha aparece. */
  children: NavChild[];
};

export type SidebarNavItem = LinkItem | GroupItem;

export interface NavVisibilityContext {
  can: (required: CapabilityRequirement) => boolean;
  isDev: boolean;
}

export const NAV_ITEMS: SidebarNavItem[] = [
  { kind: 'link', title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard },
  // O dia a dia de cada pessoa num lugar só (21/10/2026). "Meu Espaço" é o nome que o guia e o
  // onboarding já usavam para esta área.
  {
    kind: 'group',
    title: 'Meu Espaço',
    url: '/my-timesheet',
    icon: UserRound,
    defaultOpen: true,
    children: [
      { title: 'Timesheet', url: '/my-timesheet' },
      { title: 'Meu Kanban', url: '/my-kanban' },
      { title: 'Agenda', url: '/minha-agenda' },
      { title: 'E-mails', url: '/meus-emails' },
    ],
  },
  { kind: 'link', title: 'Meus Projetos', url: '/my-projects', icon: FolderOpen, hiddenWhenCan: 'portfolio:ler' },
  {
    kind: 'group',
    title: 'Comercial',
    url: '/comercial/prospeccao',
    icon: Kanban,
    children: [
      // Empresas antes de Oportunidades (19/11/2026): é a ordem do fluxo — achar e qualificar a
      // conta, depois conduzir a conversa.
      { title: 'Empresas', url: '/comercial/empresas', requiresCapability: CARTEIRA_OU_PROSPECCAO },
      { title: 'Oportunidades', url: '/comercial/prospeccao', requiresCapability: 'prospeccao:ler' },
      { title: 'Contatos', url: '/comercial/contatos', requiresCapability: 'prospeccao:ler' },
      { title: 'Métricas', url: '/comercial/metricas', requiresCapability: 'prospeccao:ler' },
    ],
  },
  {
    kind: 'group',
    title: 'Projetos',
    url: '/projetos',
    icon: FolderKanban,
    children: [
      { title: 'Portfólio', url: '/projetos/portfolio', requiresCapability: 'portfolio:ler' },
      { title: 'Produtos', url: '/projetos/produtos', requiresCapability: 'produto:ler' },
      { title: 'Alocações', url: '/projetos/alocacoes', requiresCapability: 'alocacao:ler' },
    ],
  },
  {
    kind: 'group',
    title: 'Análises',
    url: '/analises/meu-time',
    icon: BarChart3,
    children: [
      { title: 'Meu Time', url: '/analises/meu-time', requiresCapability: 'timesheet-terceiro:ler' },
      { title: 'Horas não lançadas', url: '/analises/horas-nao-lancadas', requiresCapability: 'timesheet-terceiro:ler' },
      { title: 'Horas por projeto', url: '/analises/horas-por-projeto', requiresCapability: 'timesheet-terceiro:ler' },
      { title: 'Financeiro', url: '/analises/financeiro', requiresCapability: 'financeiro:ler' },
      { title: 'Custo x Hora', url: '/analises/custo-hora', requiresCapability: 'custo-hora:ler-relatorio' },
    ],
  },
  {
    kind: 'group',
    title: 'Financeiro',
    url: '/financeiro/conciliacao',
    icon: Wallet,
    children: [
      { title: 'Conciliação', url: '/financeiro/conciliacao', requiresCapability: ['conciliacao:receber', 'conciliacao:pagar'] },
      { title: 'Impostos', url: '/financeiro/impostos', requiresCapability: 'financeiro:ler' },
    ],
  },
  {
    kind: 'group',
    title: 'Pessoas',
    url: '/employees',
    icon: Users,
    children: [
      { title: 'Funcionários', url: '/employees', requiresCapability: 'pessoa:ler-ficha-completa' },
      { title: 'Folha de Pagamento', url: '/analises/folha-pagamento', requiresCapability: 'folha:ler' },
      { title: 'Desligamentos', url: '/rh/desligamentos', requiresCapability: 'desligamento:executar' },
    ],
  },
  {
    kind: 'group',
    title: 'Ponto Eletrônico',
    url: '/jornada',
    icon: Timer,
    devOnly: true,
    children: [
      { title: 'Meu Ponto', url: '/jornada' },
      { title: 'Aprovações', url: '/jornada/aprovacoes', requiresCapability: 'ponto:aprovar' },
      { title: 'Relatórios', url: '/jornada/relatorios', requiresCapability: 'ponto:ler-relatorio' },
      { title: 'Auditoria', url: '/jornada/auditoria', requiresCapability: 'ponto:auditar' },
      { title: 'Configurações', url: '/jornada/configuracoes', requiresCapability: 'ponto:configurar' },
    ],
  },
  // Ajuda não declara capacidade de propósito: é a única entrada que todo mundo precisa
  // alcançar, e o conteúdo dela já se filtra pelo que a pessoa acessa.
  { kind: 'link', title: 'Ajuda', url: '/ajuda', icon: CircleHelp },
];

/**
 * Menu da página de Configurações (US-0065, ADR-0058). Saiu do menu lateral do Pulse: lá fica
 * só o trabalho do dia a dia, e os parâmetros da empresa ganham uma página própria, aberta pelo
 * avatar. O componente é o mesmo (`AppSidebar`), com estes itens no lugar dos do Pulse.
 *
 * Mora neste arquivo, e não num separado, porque o gate `npm run check:tour` lê as rotas daqui:
 * o passo de catálogo do guia do dono aponta para `/configuracoes/servicos`.
 *
 * As capacidades são as que cada tela já exigia em `/admin/...` (dia 1 = dia 0, ADR-0027).
 */
export const CONFIG_NAV_ITEMS: SidebarNavItem[] = [
  { kind: 'link', title: 'Visão geral', url: '/configuracoes', icon: LayoutGrid, requiresCapability: 'configuracao:editar' },
  { kind: 'link', title: 'Minha conta', url: '/configuracoes/minha-conta', icon: UserRound },
  { kind: 'link', title: 'Empresa', url: '/configuracoes/empresa', icon: Building2, requiresCapability: 'configuracao:editar' },
  {
    kind: 'group',
    title: 'Pessoas e acesso',
    url: '/configuracoes/acesso',
    icon: ShieldCheck,
    children: [
      { title: 'Perfis de acesso', url: '/configuracoes/perfis', requiresCapability: 'configuracao:editar' },
      { title: 'Exceções', url: '/configuracoes/excecoes', requiresCapability: 'configuracao:editar' },
    ],
  },
  {
    kind: 'group',
    title: 'Vendas',
    url: '/configuracoes/vendas',
    icon: Tag,
    children: [
      { title: 'Serviços', url: '/configuracoes/servicos', requiresCapability: 'catalogo:editar' },
      { title: 'Tabela de preços', url: '/configuracoes/precos', requiresCapability: 'configuracao:editar' },
    ],
  },
  {
    kind: 'group',
    title: 'Finanças',
    url: '/configuracoes/financas',
    icon: Wallet,
    children: [
      { title: 'Financeiro', url: '/configuracoes/financeiro', requiresCapability: 'configuracao:editar' },
      { title: 'Centros de custo', url: '/configuracoes/centros-de-custo', requiresCapability: 'configuracao:editar' },
    ],
  },
  {
    kind: 'group',
    title: 'Tributação',
    url: '/configuracoes/tributacao',
    icon: Landmark,
    children: [
      { title: 'Impostos', url: '/configuracoes/impostos', requiresCapability: 'configuracao:editar' },
      { title: 'Encargos da folha', url: '/configuracoes/encargos', requiresCapability: 'configuracao:editar' },
    ],
  },
  {
    kind: 'group',
    title: 'Rotina do time',
    url: '/configuracoes/rotina',
    icon: CalendarDays,
    children: [
      { title: 'Feriados e folgas', url: '/configuracoes/feriados', requiresCapability: 'configuracao:editar' },
      { title: 'Atividades internas', url: '/configuracoes/atividades', requiresCapability: 'configuracao:editar' },
    ],
  },
  { kind: 'link', title: 'Alertas', url: '/configuracoes/alertas', icon: Bell, requiresCapability: 'configuracao:editar' },
  { kind: 'link', title: 'Integrações', url: '/configuracoes/integracoes', icon: Plug, requiresCapability: 'integracoes:gerir' },
];

export function visibleChildren(item: GroupItem, ctx: NavVisibilityContext): NavChild[] {
  return item.children.filter((c) => !c.requiresCapability || ctx.can(c.requiresCapability));
}

export function isNavItemVisible(item: SidebarNavItem, ctx: NavVisibilityContext): boolean {
  if (item.devOnly && !ctx.isDev) return false;
  if (item.kind === 'group') return visibleChildren(item, ctx).length > 0;
  if (item.requiresCapability && !ctx.can(item.requiresCapability)) return false;
  if (item.hiddenWhenCan && ctx.can(item.hiddenWhenCan)) return false;
  return true;
}
