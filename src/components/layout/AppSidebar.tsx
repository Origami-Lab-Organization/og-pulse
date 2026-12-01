import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { NAV_ITEMS, isNavItemVisible, visibleChildren, type GroupItem, type NavChild, type SidebarNavItem } from './sidebar-nav';
import logo from '@/assets/logo.png';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar';


function isChildActive(url: string, pathname: string) {
  return pathname === url || pathname.startsWith(url + '/');
}

/**
 * Qual filha do grupo marcar como ativa — a de caminho MAIS ESPECÍFICO que casa com a rota.
 *
 * Marcar toda filha que casa acende duas de uma vez sempre que uma url é prefixo da outra:
 * em `/projetos/alocacoes`, Portfólio (`/projetos`) acendia junto com Alocações. O menu
 * passava a dizer que a pessoa está em dois lugares ao mesmo tempo.
 */
function activeChildUrl(children: readonly NavChild[], pathname: string): string | null {
  let ativa: string | null = null;
  for (const child of children) {
    if (!isChildActive(child.url, pathname)) continue;
    if (ativa === null || child.url.length > ativa.length) ativa = child.url;
  }
  return ativa;
}

function isGroupActive(item: GroupItem, pathname: string) {
  return item.children.some((c) => isChildActive(c.url, pathname));
}

/** Bolinha de pendência (US-0065). No menu recolhido, vai para o canto do ícone. */
function PendingDot() {
  return (
    <span
      aria-label="Pendente"
      className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-warning group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:right-1.5 group-data-[collapsible=icon]:top-1.5"
    />
  );
}

interface AppSidebarProps {
  /** Itens do menu. O do Pulse por padrão; a página de Configurações passa os dela. */
  items?: SidebarNavItem[];
  /** Nome no topo do menu. */
  titulo?: string;
  /** Primeiro item, para sair da página (Configurações: "Voltar ao Pulse"). */
  voltar?: { titulo: string; url: string };
  /** Urls com pendência, marcadas com a bolinha (US-0065). */
  pendentes?: ReadonlySet<string>;
  /** Texto curto à direita de um link, por url (ex.: "9/11" na Visão geral). */
  contadores?: Readonly<Record<string, string>>;
}

export function AppSidebar({ items = NAV_ITEMS, titulo = 'Pulse', voltar, pendentes, contadores }: AppSidebarProps = {}) {
  const { state, setOpen } = useSidebar();
  const collapsed = state === 'collapsed';
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();

  // A home é a mesma para todo mundo; o resto do menu decide por capacidade (ADR-0027).
  // Nenhuma checagem de papel sobrou nesta camada.
  const homeRoute = '/dashboard';
  const visibility = { can, isDev: import.meta.env.DEV };
  const visibleItems = items.filter((item) => isNavItemVisible(item, visibility));
  const allUrls = items.flatMap((item) => (item.kind === 'group' ? item.children.map((c) => c.url) : [item.url]));

  // Um grupo aberto por vez (27/10/2026, pedido do Italo: "se um grupo abre, outro deve
  // fechar"). Começa no grupo da rota atual; fora de qualquer grupo, no que abre por padrão
  // (Meu Espaço).
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    const grupos = items.filter((item): item is GroupItem => item.kind === 'group');
    const inicial =
      grupos.find((item) => isGroupActive(item, location.pathname)) ?? grupos.find((item) => item.defaultOpen);
    return inicial ? [inicial.title] : [];
  });

  // Navegar direto para uma URL dentro de um grupo (voltar do navegador, link) abre esse grupo
  // e fecha os outros.
  useEffect(() => {
    const ativo = items.filter((item): item is GroupItem => item.kind === 'group').find((item) =>
      isGroupActive(item, location.pathname),
    );
    if (ativo) setOpenGroups([ativo.title]);
  }, [location.pathname, items]);

  const toggleGroup = (title: string, open: boolean) => {
    setOpenGroups((prev) => (open ? [title] : prev.filter((g) => g !== title)));
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-0">
        {/* px-2.5 = 10px — centra ícone de 28px perfeitamente nos 48px colapsados (10+28+10) */}
        <div className="flex h-12 items-center px-2.5 gap-2 overflow-hidden">
          <button
            onClick={() => navigate(homeRoute)}
            className="shrink-0 flex items-center gap-2 hover:opacity-80 transition-opacity focus-visible:outline-none rounded-md"
          >
            <img src={logo} alt="Pulse" className="h-7 w-7 flex-shrink-0" />
            <span className={cn(
              'font-semibold text-sidebar-foreground whitespace-nowrap overflow-hidden',
              'transition-[max-width,opacity] duration-300 ease-in-out',
              collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'
            )}>
              {titulo}
            </span>
          </button>
        </div>
      </SidebarHeader>

      {/*
        As âncoras `data-tour` são geradas em TODOS os ramos — link, grupo recolhido, grupo
        aberto e filha — de propósito. No projete.app o atributo saiu só no ramo sem submenu,
        e adicionar um submenu derrubava o passo do guia sem quebrar teste nenhum. Aqui a
        prova é `npm run check:tour`, que falha se um seletor de `ownerGuide.ts` não tiver
        âncora correspondente (PUL-250).
      */}
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {voltar && (
                <>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip={voltar.titulo}>
                      <NavLink to={voltar.url} className="flex items-center gap-3">
                        <ArrowLeft className="h-4 w-4" />
                        <span>{voltar.titulo}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <div className="mx-2 my-1.5 h-px bg-sidebar-border" role="separator" />
                </>
              )}
              {visibleItems.map((item) => {
                if (item.kind === 'link') {
                  // Um link que é prefixo de outro (Visão geral em `/configuracoes`) só acende
                  // quando nenhum caminho mais específico do menu casa com a rota.
                  const active =
                    isChildActive(item.url, location.pathname) &&
                    !allUrls.some((u) => u.length > item.url.length && u.startsWith(item.url) && isChildActive(u, location.pathname));
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                        <NavLink to={item.url} className="flex items-center gap-3" data-tour={`nav-${item.url}`}>
                          <item.icon className="h-4 w-4" />
                          <span>{item.title}</span>
                          {contadores?.[item.url] && (
                            <span className="ml-auto font-mono text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                              {contadores[item.url]}
                            </span>
                          )}
                          {pendentes?.has(item.url) && <PendingDot />}
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }

                const groupActive = isGroupActive(item, location.pathname);
                const groupPending = !!pendentes && visibleChildren(item, visibility).some((c) => pendentes.has(c.url));
                const groupOpen = openGroups.includes(item.title);

                if (collapsed) {
                  // Collapsed + group: expand sidebar and open this group (no navigation)
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        isActive={groupActive}
                        tooltip={item.title}
                        data-tour={`nav-group-${item.url}`}
                        onClick={() => {
                          toggleGroup(item.title, true);
                          setOpen(true);
                        }}
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                        {groupPending && <PendingDot />}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }

                return (
                  <SidebarMenuItem key={item.title}>
                    <Collapsible
                      open={groupOpen}
                      onOpenChange={(open) => toggleGroup(item.title, open)}
                      className="group/collapsible"
                    >
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton
                          tooltip={item.title}
                          data-tour={`nav-group-${item.url}`}
                          className={cn(groupActive && 'text-sidebar-accent-foreground font-medium')}
                        >
                          <item.icon className="h-4 w-4" />
                          <span>{item.title}</span>
                          {groupPending && !groupOpen && <PendingDot />}
                          <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-180" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
                        <SidebarMenuSub>
                          {visibleChildren(item, visibility).map((child) => (
                            <SidebarMenuSubItem key={child.url}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={child.url === activeChildUrl(item.children, location.pathname)}
                              >
                                <NavLink to={child.url} data-tour={`nav-${child.url}`} className="flex items-center gap-2">
                                  <span className="truncate">{child.title}</span>
                                  {pendentes?.has(child.url) && <PendingDot />}
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </Collapsible>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
