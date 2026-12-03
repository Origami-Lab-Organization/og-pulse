import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isNavItemVisible, type NavVisibilityContext } from '@/components/layout/sidebar-nav';
import { NAV_SECTIONS, canFromCapabilities, visibleTabs } from '@/components/layout/nav-config';
import { HELP_GROUPS } from '@/content/helpTopics';
import { stepsForCapabilities } from '@/lib/tour';
import { hasAnyCapability, type CapabilityKey } from '@/lib/access/capabilities';

/**
 * US-0089, cenário 4 — "Meus Projetos" sai do menu de todos e o Portfólio é o caminho para os
 * projetos: menu, rota, endereço antigo, ajuda e tour.
 */

const COLABORADOR = ['projeto:ler', 'timesheet-proprio:apontar'] as CapabilityKey[];
const GERENTE = ['projeto:ler', 'projeto:editar', 'portfolio:ler', 'financeiro:ler'] as CapabilityKey[];
const PORTFOLIO_SEM_FINANCEIRO = ['projeto:ler', 'portfolio:ler'] as CapabilityKey[];

describe('cenário 4: um caminho só para os projetos', () => {
  const ctx = (capacidades: string[]): NavVisibilityContext => ({
    can: (required) => hasAnyCapability(capacidades, required),
    isDev: false,
  });
  const visiveis = (capacidades: string[]) => NAV_ITEMS.filter((item) => isNavItemVisible(item, ctx(capacidades)));
  const titulos = (capacidades: string[]) =>
    visiveis(capacidades).flatMap((item) => (item.kind === 'group' ? item.children.map((c) => c.title) : [item.title]));

  it('ninguém tem "Meus Projetos" no menu; todos que leem projetos têm o Portfólio', () => {
    for (const capacidades of [COLABORADOR, GERENTE, PORTFOLIO_SEM_FINANCEIRO]) {
      expect(titulos(capacidades)).not.toContain('Meus Projetos');
      expect(titulos(capacidades)).toContain('Portfólio');
    }
    expect(NAV_ITEMS.some((item) => item.url === '/my-projects')).toBe(false);
  });

  it('o menu de cima também leva o Colaborador ao Portfólio', () => {
    const projetos = NAV_SECTIONS.find((s) => s.label === 'Projetos')!;
    expect(visibleTabs(projetos, canFromCapabilities(COLABORADOR)).map((t) => t.title)).toEqual(['Portfólio']);
  });

  it('a rota do Portfólio pede projeto:ler; /my-projects abre o Portfólio e /my-projects/:id, o projeto', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toMatch(/path="\/projetos\/portfolio"\s+element=\{\s*<RoleProtectedRoute requireCapability="projeto:ler">/);
    expect(app).toMatch(/path="\/my-projects"\s+element=\{<Navigate to="\/projetos\/portfolio" replace \/>\}/);
    expect(app).toMatch(/path="\/my-projects\/:id"\s+element=\{<RedirectMeuProjeto \/>\}/);
    expect(app).not.toMatch(/pages\/MyProjects/);
  });

  it('a ajuda do Portfólio é de quem lê projetos; não há mais tópico de Meus Projetos', () => {
    const topicos = HELP_GROUPS.flatMap((g) => g.topics);
    expect(topicos.find((t) => t.id === 'portfolio')?.requiresCapability).toBe('projeto:ler');
    expect(topicos.some((t) => t.route === '/my-projects')).toBe(false);
  });

  it('o tour do Colaborador aponta para o Portfólio; o do Gerente, para o portfólio inteiro', () => {
    const doColaborador = stepsForCapabilities(COLABORADOR).find((s) => s.id === 'my-projects');
    expect(doColaborador?.selectors).toContain('[data-tour="nav-/projetos/portfolio"]');
    expect(stepsForCapabilities(COLABORADOR).flatMap((s) => s.selectors).join(' ')).not.toMatch(/my-projects/);
    const doGerente = stepsForCapabilities(GERENTE).map((s) => s.id);
    expect(doGerente).toContain('projects');
    expect(doGerente).not.toContain('my-projects');
  });
});
