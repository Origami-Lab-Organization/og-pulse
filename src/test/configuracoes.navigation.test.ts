import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CONFIG_NAV_ITEMS,
  NAV_ITEMS,
  isNavItemVisible,
  visibleChildren,
  type NavVisibilityContext,
  type SidebarNavItem,
} from '@/components/layout/sidebar-nav';
import { hasAnyCapability } from '@/lib/access/capabilities';
import { ITENS_DE_CONFIGURACAO } from '@/lib/configuracoes/minimoParaFuncionar';

/** US-0065: Configurações sai do menu lateral e vira uma página com menu próprio. */

const ctx = (capabilities: string[]): NavVisibilityContext => ({
  can: (required) => hasAnyCapability(capabilities, required),
  isDev: false,
});

const ADMIN = ctx(['configuracao:editar', 'catalogo:editar', 'integracoes:gerir']);
const COLABORADOR = ctx(['timesheet-proprio:apontar']);

function urls(items: SidebarNavItem[], c: NavVisibilityContext): string[] {
  return items
    .filter((item) => isNavItemVisible(item, c))
    .flatMap((item) => (item.kind === 'group' ? visibleChildren(item, c).map((ch) => ch.url) : [item.url]));
}

const app = readFileSync('src/App.tsx', 'utf8');

/** Capacidade exigida pela rota no App.tsx; `null` = só autenticado. */
function capacidadeDaRota(path: string): string | null | undefined {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const comCap = new RegExp(`path="${escaped}"\\s+element=\\{\\s*<RoleProtectedRoute requireCapability="([^"]+)">`).exec(app);
  if (comCap) return comCap[1];
  if (new RegExp(`path="${escaped}" element=\\{<ProtectedRoute>`).test(app)) return null;
  return undefined;
}

describe('cenário 1: o menu do dia a dia não tem Configurações', () => {
  it('nenhum item do menu do Pulse aponta para /admin ou /configuracoes, nem para o admin', () => {
    for (const url of urls(NAV_ITEMS, ADMIN)) {
      expect(url.startsWith('/admin')).toBe(false);
      expect(url.startsWith('/configuracoes')).toBe(false);
    }
    expect(NAV_ITEMS.some((i) => i.title === 'Configurações')).toBe(false);
  });
});

describe('cenários 6 e 7: o menu da página de Configurações', () => {
  it('admin vê Visão geral, Minha conta e todas as seções', () => {
    expect(urls(CONFIG_NAV_ITEMS, ADMIN)).toEqual([
      '/configuracoes',
      '/configuracoes/minha-conta',
      '/configuracoes/empresa',
      '/configuracoes/perfis',
      '/configuracoes/excecoes',
      '/configuracoes/servicos',
      '/configuracoes/precos',
      '/configuracoes/financeiro',
      '/configuracoes/centros-de-custo',
      '/configuracoes/impostos',
      '/configuracoes/encargos',
      '/configuracoes/feriados',
      '/configuracoes/atividades',
      '/configuracoes/alertas',
      '/configuracoes/integracoes',
    ]);
  });

  it('os perfis de acesso e as exceções ficam no grupo "Permissões" (Victor, 02/12/2026)', () => {
    const grupo = CONFIG_NAV_ITEMS.find((item) => item.kind === 'group' && item.url === '/configuracoes/acesso');
    expect(grupo?.title).toBe('Permissões');
    const filhos = grupo?.kind === 'group' ? grupo.children.map((c) => c.url) : [];
    expect(filhos).toEqual(['/configuracoes/perfis', '/configuracoes/excecoes']);
  });

  it('quem não configura a empresa vê só Minha conta', () => {
    expect(urls(CONFIG_NAV_ITEMS, COLABORADOR)).toEqual(['/configuracoes/minha-conta']);
  });

  it('quem só edita o catálogo vê Minha conta e Serviços, sem Visão geral', () => {
    expect(urls(CONFIG_NAV_ITEMS, ctx(['catalogo:editar']))).toEqual(['/configuracoes/minha-conta', '/configuracoes/servicos']);
  });

  it('cada item da Visão geral existe no menu com a mesma capacidade', () => {
    const doMenu = new Map<string, unknown>();
    for (const item of CONFIG_NAV_ITEMS) {
      if (item.kind === 'group') item.children.forEach((c) => doMenu.set(c.url, c.requiresCapability));
      else doMenu.set(item.url, item.requiresCapability);
    }
    // Minha conta é de todo mundo; o item "Seu cadastro no time" só aparece para quem configura.
    for (const item of ITENS_DE_CONFIGURACAO.filter((i) => i.id !== 'cadastro')) {
      expect(doMenu.has(item.url)).toBe(true);
      expect(doMenu.get(item.url)).toBe(item.capacidade);
    }
    expect(doMenu.get('/configuracoes/minha-conta')).toBeUndefined();
  });
});

describe('rotas: mesma capacidade de antes e links antigos', () => {
  const ANTES: Record<string, string> = {
    perfis: 'configuracao:editar',
    excecoes: 'configuracao:editar',
    servicos: 'catalogo:editar',
    'servicos/:lineId': 'catalogo:editar',
    precos: 'configuracao:editar',
    financeiro: 'configuracao:editar',
    encargos: 'configuracao:editar',
    feriados: 'configuracao:editar',
    'centros-de-custo': 'configuracao:editar',
    atividades: 'configuracao:editar',
    alertas: 'configuracao:editar',
    integracoes: 'integracoes:gerir',
  };

  it.each(Object.entries(ANTES))('/configuracoes/%s exige %s', (sub, cap) => {
    expect(capacidadeDaRota(`/configuracoes/${sub}`)).toBe(cap);
  });

  it('o link antigo /configuracoes/lembretes leva a Alertas', () => {
    expect(app).toContain('<Route path="/configuracoes/lembretes" element={<Navigate to="/configuracoes/alertas" replace />} />');
  });

  it('Visão geral exige configuracao:editar; Minha conta só login', () => {
    expect(capacidadeDaRota('/configuracoes')).toBe('configuracao:editar');
    expect(capacidadeDaRota('/configuracoes/minha-conta')).toBeNull();
  });

  it('o menu e as rotas concordam na capacidade', () => {
    for (const item of CONFIG_NAV_ITEMS) {
      const filhos = item.kind === 'group' ? item.children : [item];
      for (const f of filhos) {
        const esperado = f.requiresCapability ?? null;
        expect(capacidadeDaRota(f.url)).toBe(esperado);
      }
    }
  });

  it('cenário 8: /admin/* redireciona, e o retorno do Conta Azul continua no endereço antigo', () => {
    expect(app).toContain('<Route path="/admin/*" element={<RedirecionaAdminParaConfiguracoes />} />');
    expect(capacidadeDaRota('/admin/integracoes/conta-azul/retorno')).toBe('integracoes:gerir');
    expect(capacidadeDaRota('/admin/perfis')).toBeUndefined();
  });

  it('o rewrite da Vercel conhece /configuracoes (senão o F5 dá 404)', () => {
    const vercel = readFileSync('vercel.json', 'utf8');
    expect(vercel).toMatch(/\|configuracoes\|/);
  });

  it('nenhum link interno aponta mais para /admin, fora do retorno do Conta Azul', () => {
    const arquivos = ['src/lib/ownerGuide.ts', 'src/lib/tour.ts', 'src/content/helpTopics.ts', 'src/components/layout/UserMenu.tsx'];
    for (const arquivo of arquivos) expect(readFileSync(arquivo, 'utf8')).not.toMatch(/['"`]\/admin\b/);
  });
});
