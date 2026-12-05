import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DndContext } from '@dnd-kit/core';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { RedirecionaParaOportunidades } from '@/components/layout/RedirecionaParaOportunidades';
import { NAV_ITEMS } from '@/components/layout/sidebar-nav';
import { NAV_SECTIONS } from '@/components/layout/nav-config';
import { HELP_GROUPS } from '@/content/helpTopics';
import { TOUR_STEPS } from '@/lib/tour';
import { linkDaOportunidade, ROTA_ANTIGA_DAS_OPORTUNIDADES, ROTA_DAS_OPORTUNIDADES } from '@/lib/prospecting/rotas';
import { commercialContactHref } from '@/services/commercialContactService';
import { DOMAIN_LABELS } from '@/types/accessProfile';
import { ProspectKanbanCard } from '@/components/prospeccao/ProspectKanbanCard';
import { OpportunityHeader } from '@/components/prospeccao/OpportunityHeader';
import { CompanyOpportunityList } from '@/components/prospeccao/CompanyOpportunityList';
import {
  opportunityCompany,
  opportunityName,
  opportunityTitleOrCompany,
  ownOpportunityName,
  type ProspectWithCompany,
} from '@/types/prospect';
import type { CompanyFit } from '@/types/receita';
import { citar, contatoResumo } from '../../apps/mcp-prospeccao/src/format';

/**
 * US-0100 — Oportunidades no lugar de Prospecção, e o título pela empresa: o endereço novo com o
 * antigo redirecionando (com a query), menu, tour e ajuda; o card, a ficha e a lista da empresa com
 * a empresa no título e o serviço e o nome abaixo; as citações "Empresa · Nome"; Perfis de acesso; e
 * o chat citando pela empresa.
 */

const estado = vi.hoisted(() => ({ fits: null as CompanyFit[] | null }));
const atualizar = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ employee: { id: 'emp-1', tenant_id: 't1' }, can: () => true }),
}));
vi.mock('@/hooks/useServices', () => ({
  useServices: () => ({ data: [{ id: 's-lei', name: 'Lei do Bem', serviceLineId: 'l-fomento', isActive: true }] }),
}));
vi.mock('@/hooks/useServiceLines', () => ({
  useServiceLines: () => ({ data: [{ id: 'l-fomento', name: 'Fomento', isActive: true }] }),
}));
vi.mock('@/hooks/useFitDoCatalogo', () => ({
  useFitDoCatalogo: () => ({ projetar: () => estado.fits, servicos: [], grupos: [], linhas: [] }),
}));
vi.mock('@/hooks/useEmployeeDirectory', () => ({ useEmployeeDirectoryMap: () => ({ byId: new Map() }) }));
vi.mock('@/hooks/useProspectTasks', () => ({ usePendingProspectTasks: () => ({ porContato: new Map() }) }));
vi.mock('@/hooks/useProspects', () => ({ useUpdateProspect: () => ({ mutate: atualizar, isPending: false }) }));
vi.mock('@/hooks/useProspectDeal', () => ({ useProspectBudget: () => ({ data: null }) }));
vi.mock('@/hooks/useBant', () => ({ useBant: () => ({ bant: undefined, isLoading: true }) }));
// O resto do cabeçalho (avançar, aviso da proposta, régua, desfecho) não é desta história.
vi.mock('@/components/prospeccao/ProspectAdvanceButton', () => ({ ProspectAdvanceButton: () => null }));
vi.mock('@/components/prospeccao/AvisoDaProposta', () => ({ AvisoDaPropostaNaFicha: () => null, AvisoNoCard: () => null }));
vi.mock('@/components/prospeccao/OpportunityOutcomeStrip', () => ({ OpportunityOutcomeStrip: () => null }));
vi.mock('@/components/prospeccao/ProspectStageStepper', () => ({ ProspectStageStepper: () => null }));

function oportunidade(extra: Partial<ProspectWithCompany> = {}): ProspectWithCompany {
  return {
    id: 'p1',
    tenant_id: 't1',
    company_id: 'c1',
    title: null,
    contact_id: null,
    contact_name: null,
    contact_role: null,
    contact_email: null,
    contact_phone: null,
    linkedin_url: null,
    instagram_url: null,
    primary_channel: 'email',
    owner_id: null,
    lever: null,
    stage: 'qualificado',
    first_touch_at: null,
    activity_count: 0,
    next_activity_on: null,
    discard_reason: null,
    discarded_at: null,
    won_on: null,
    won_value: null,
    estimated_value: null,
    notes: null,
    service_id: null,
    closed_at: null,
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    company: { id: 'c1', name: 'Prumo' } as ProspectWithCompany['company'],
    contacts: [],
    ...extra,
  };
}

const COM_SERVICO = { service_id: 's-lei' };
const COM_NOME = { title: 'Extensão do contrato' };
const SERVICO = 'Fomento › Lei do Bem';

beforeEach(() => {
  vi.clearAllMocks();
  estado.fits = null;
});

describe('a regra do título (Decisões 2 e 3)', () => {
  it.each([
    ['só a empresa', {}, 'Prumo', null, 'Prumo'],
    ['com nome próprio', COM_NOME, 'Prumo', 'Extensão do contrato', 'Prumo · Extensão do contrato'],
    ['nome igual ao da empresa não conta como nome', { title: 'Prumo' }, 'Prumo', null, 'Prumo'],
    ['renovação (Cenário 10)', { title: 'Renovação — Portal' }, 'Prumo', 'Renovação — Portal', 'Prumo · Renovação — Portal'],
    ['sem empresa ligada, o nome faz de título', { company: null, title: 'Sem conta' }, 'Sem conta', null, 'Sem conta'],
  ])('%s', (_caso, extra, titulo, nome, citacao) => {
    const p = oportunidade(extra as Partial<ProspectWithCompany>);
    expect(opportunityCompany(p)).toBe(titulo);
    expect(ownOpportunityName(p)).toBe(nome);
    expect(opportunityName(p)).toBe(citacao);
  });

  it('o título padrão do orçamento e do projeto do Ganho continua o de antes (fora do escopo)', () => {
    expect(opportunityTitleOrCompany(oportunidade(COM_NOME))).toBe('Extensão do contrato');
    expect(opportunityTitleOrCompany(oportunidade())).toBe('Prumo');
  });
});

describe('o endereço novo (Cenários 1 a 3)', () => {
  function Onde() {
    const { pathname, search } = useLocation();
    return <div data-testid="onde">{pathname + search}</div>;
  }

  const abrir = (url: string) => {
    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={ROTA_ANTIGA_DAS_OPORTUNIDADES} element={<RedirecionaParaOportunidades />} />
          <Route path={ROTA_DAS_OPORTUNIDADES} element={<Onde />} />
        </Routes>
      </MemoryRouter>,
    );
    return screen.getByTestId('onde').textContent;
  };

  it.each([
    ['/comercial/prospeccao', '/comercial/oportunidades'],
    ['/comercial/prospeccao?oportunidade=p1', '/comercial/oportunidades?oportunidade=p1'],
    ['/comercial/prospeccao?contato=p1', '/comercial/oportunidades?contato=p1'],
    ['/comercial/prospeccao?empresa=12345678000190', '/comercial/oportunidades?empresa=12345678000190'],
    ['/comercial/prospeccao?aba=metricas', '/comercial/oportunidades?aba=metricas'],
  ])('%s → %s', (de, para) => {
    expect(abrir(de)).toBe(para);
  });

  const app = readFileSync('src/App.tsx', 'utf8');

  it('os atalhos antigos vão direto ao endereço novo, sem passar pelo antigo', () => {
    for (const atalho of ['/pipeline', '/crm', '/comercial', '/budgets']) {
      expect(app).toContain(`<Route path="${atalho}" element={<Navigate to={ROTA_DAS_OPORTUNIDADES} replace />} />`);
    }
    expect(app).not.toContain('to="/comercial/prospeccao"');
  });

  it('o endereço novo pede prospeccao:ler, como o antigo pedia (Cenário 15)', () => {
    expect(app).toMatch(
      /path="\/comercial\/oportunidades"\s*element=\{\s*<RoleProtectedRoute requireCapability="prospeccao:ler">\s*<Prospeccao \/>/,
    );
  });

  it('menu lateral, menu de cima, tour e ajuda apontam para o endereço novo', () => {
    const comercial = NAV_ITEMS.find((i) => i.kind === 'group' && i.title === 'Comercial');
    expect(comercial?.url).toBe(ROTA_DAS_OPORTUNIDADES);
    expect(comercial?.kind === 'group' && comercial.children.find((c) => c.title === 'Oportunidades')?.url).toBe(ROTA_DAS_OPORTUNIDADES);
    const secao = NAV_SECTIONS.find((s) => s.label === 'Comercial');
    expect(secao?.url).toBe(ROTA_DAS_OPORTUNIDADES);
    expect(TOUR_STEPS.find((s) => s.id === 'prospeccao')?.selectors).toContain(`[data-tour="nav-${ROTA_DAS_OPORTUNIDADES}"]`);
    const ajuda = HELP_GROUPS.flatMap((g) => g.topics).find((t) => t.id === 'prospeccao');
    expect(ajuda?.route).toBe(ROTA_DAS_OPORTUNIDADES);
  });

  it('os links que abrem uma Oportunidade usam o endereço novo', () => {
    expect(linkDaOportunidade('a b')).toBe('/comercial/oportunidades?oportunidade=a%20b');
    expect(commercialContactHref('p1')).toBe('/comercial/oportunidades?oportunidade=p1');
  });
});

describe('nenhuma tela chama o quadro de Prospecção (Cenário 4)', () => {
  it.each([
    ['src/components/conciliacao/RevenueOutsideProjects.tsx', 'Oportunidades'],
    ['src/components/prospeccao/ProspectMetrics.tsx', 'Crie Oportunidades para acompanhar as métricas.'],
    ['src/components/prospeccao/metrics/MethodSheet.tsx', 'métricas das Oportunidades'],
    ['src/components/prospeccao/ProspectCompanySelect.tsx', 'Empresas do Comercial'],
    ['src/hooks/useProspectCompanies.ts', 'empresa do Comercial'],
  ])('%s', (arquivo, novo) => {
    // Só o que vai para a tela: comentário de código pode contar a história do nome antigo.
    const texto = readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(texto).toContain(novo);
    expect(texto).not.toMatch(/(na|da) Prospecção/);
  });

  it('a ajuda descreve o card como ele passa a ser', () => {
    const ajuda = HELP_GROUPS.flatMap((g) => g.topics).find((t) => t.id === 'prospeccao');
    expect(ajuda?.how.join(' ')).toContain('Cada card leva a empresa no título e, abaixo, o serviço e o nome da Oportunidade');
    expect(ajuda?.how.join(' ')).not.toMatch(/funil/i);
  });
});

describe('Perfis de acesso (Cenário 5)', () => {
  it('o grupo das capacidades do Comercial se chama "Empresas e oportunidades"', () => {
    expect(DOMAIN_LABELS.prospeccao).toBe('Empresas e oportunidades');
  });

  it('a migration só troca rótulo e descrição, sem tocar em quem tem a capacidade', () => {
    const sql = readFileSync('supabase/migrations/20261205110000_rotulo_de_empresas_e_oportunidades.sql', 'utf8');
    const comandos = sql.replace(/--.*$/gm, '');
    expect(comandos).toContain("'Ler empresas e oportunidades'");
    expect(comandos).toContain("'Editar empresas e oportunidades'");
    expect(comandos).toMatch(/UPDATE public\.capabilities/);
    expect(comandos).not.toMatch(/role_capabilities|user_capability_overrides|default_role_capabilities|INSERT|DELETE/i);
  });
});

describe('o card (Cenários 7 a 10)', () => {
  const card = (extra: Partial<ProspectWithCompany> = {}) =>
    render(
      <DndContext>
        <ProspectKanbanCard prospect={oportunidade(extra)} currentStage="qualificado" emAndamentoPorEmpresa={new Map()} onOpen={vi.fn()} />
      </DndContext>,
    );
  // O card inteiro é arrastável (papel de botão do dnd-kit); o conteúdo fica no <button> de abrir.
  const linhasDoCard = () => Array.from(document.querySelector('button')!.children).map((el) => el.textContent);
  const fit = (nota: number): CompanyFit => ({ frente: 'studio', serviceId: 's-mvp', rotulo: 'MVP', nota, motivos: [] });

  it('só com a empresa: a empresa no título e nada novo abaixo dele', () => {
    card();
    expect(linhasDoCard()[0]).toBe('Prumo');
    expect(screen.queryByTitle(/^Serviço:/)).toBeNull();
    expect(screen.queryByTitle(/^Nome:/)).toBeNull();
  });

  it('com serviço e nome: empresa, serviço numa linha e nome na outra, antes dos contatos', () => {
    card({ ...COM_SERVICO, ...COM_NOME });
    expect(linhasDoCard().slice(0, 4)).toEqual(['Prumo', SERVICO, 'Extensão do contrato', 'Sem contato']);
  });

  it.each([
    ['só o serviço', COM_SERVICO, SERVICO],
    ['só o nome', COM_NOME, 'Extensão do contrato'],
  ])('%s: só aparece a linha que existe', (_caso, extra, linha) => {
    card(extra);
    expect(linhasDoCard().slice(0, 3)).toEqual(['Prumo', linha, 'Sem contato']);
  });

  it('com serviço escolhido, o "Maior fit" sai; sem serviço, ele continua', () => {
    estado.fits = [fit(80)];
    const { unmount } = card(COM_SERVICO);
    expect(screen.queryByTitle(/^Maior fit/)).toBeNull();
    unmount();
    card();
    expect(screen.getByTitle('Maior fit: MVP (80 de 100)')).toBeInTheDocument();
  });

  it('duas da mesma empresa: as duas com a empresa no título e o aviso da outra (Cenário 9)', () => {
    const outra = oportunidade({ id: 'p2', stage: 'em_cadencia', title: 'Portal' });
    render(
      <DndContext>
        <ProspectKanbanCard
          prospect={oportunidade(COM_NOME)}
          currentStage="qualificado"
          emAndamentoPorEmpresa={new Map([['c1', [oportunidade(COM_NOME), outra]]])}
          onOpen={vi.fn()}
        />
      </DndContext>,
    );
    expect(linhasDoCard()[0]).toMatch(/^Prumo/);
    expect(screen.getByText(/Outra oportunidade desta empresa em andamento/)).toBeInTheDocument();
  });
});

describe('a ficha (Cenário 11)', () => {
  const noop = () => undefined;
  const ficha = (extra: Partial<ProspectWithCompany> = {}) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Dialog open>
            <DialogContent>
              <OpportunityHeader
                prospect={oportunidade(extra)}
                atividades={[]}
                responsavel="Ana Lima"
                somenteLeitura={false}
                editando={false}
                onEditar={noop}
                onGanhar={noop}
                onDescartar={noop}
                onRegistrarReuniao={noop}
                onQualificar={noop}
                onReabrir={noop}
                onDesfazerGanho={noop}
                onVoltar={noop}
                onExcluir={noop}
                onDevolver={noop}
                onCriarProjeto={noop}
              />
            </DialogContent>
          </Dialog>
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('o título é a empresa; abaixo, o serviço e o nome; depois o responsável e o último contato', () => {
    ficha({ ...COM_SERVICO, ...COM_NOME });
    expect(screen.getByRole('heading', { name: 'Prumo' })).toBeInTheDocument();
    expect(screen.getByTitle(`Serviço: ${SERVICO}`)).toBeInTheDocument();
    expect(screen.getByTitle('Nome: Extensão do contrato')).toBeInTheDocument();
    expect(screen.getByText('Ana Lima · Nenhum contato registrado ainda')).toBeInTheDocument();
  });

  it('edita o nome pelo lápis: o campo vem com o nome e salva o texto novo', () => {
    ficha(COM_NOME);
    fireEvent.click(screen.getByRole('button', { name: 'Editar nome da oportunidade' }));
    const campo = screen.getByRole('textbox', { name: 'Nome da oportunidade' });
    expect(campo).toHaveValue('Extensão do contrato');
    fireEvent.change(campo, { target: { value: 'Fase 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(atualizar).toHaveBeenCalledWith({ id: 'p1', updates: { title: 'Fase 2' } }, expect.anything());
    expect(screen.getByRole('heading', { name: 'Prumo' })).toBeInTheDocument();
  });

  it('sem nome, o lápis fica ao lado da empresa; salvar vazio deixa só a empresa', () => {
    ficha();
    expect(screen.queryByTitle(/^Nome:/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Editar nome da oportunidade' }));
    const campo = screen.getByRole('textbox', { name: 'Nome da oportunidade' });
    expect(campo).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(atualizar).toHaveBeenCalledWith({ id: 'p1', updates: { title: null } }, expect.anything());
  });
});

describe('a página da empresa (Cenário 13)', () => {
  const lista = (oportunidades: ProspectWithCompany[]) =>
    render(<CompanyOpportunityList opportunities={oportunidades} onOpenOpportunity={vi.fn()} />);

  it('cada linha mostra o serviço e o nome, sem repetir a empresa', () => {
    lista([oportunidade({ ...COM_SERVICO, ...COM_NOME }), oportunidade({ id: 'p2', title: 'Portal' })]);
    const [primeira, segunda] = screen.getAllByRole('button');
    expect(within(primeira).getByText(`${SERVICO} · Extensão do contrato`)).toBeInTheDocument();
    expect(within(segunda).getByText('Portal')).toBeInTheDocument();
    expect(screen.queryByText('Prumo')).toBeNull();
  });
});

describe('o chat cita cada Oportunidade pela empresa (Cenário 6)', () => {
  it.each([
    ['empresa e nome', { ...COM_NOME, contact_name: 'Maria' }, 'Prumo · Extensão do contrato'],
    ['só a empresa, mesmo com contato', { contact_name: 'Maria' }, 'Prumo'],
    ['sem empresa, o nome', { company: null, title: 'Sem conta', contact_name: 'Maria' }, 'Sem conta'],
    ['sem empresa e sem nome, o contato', { company: null, contact_name: 'Maria' }, 'Maria'],
  ])('%s', (_caso, extra, esperado) => {
    expect(citar(oportunidade(extra as Partial<ProspectWithCompany>))).toBe(esperado);
  });

  it('a lista do chat abre cada linha pela empresa', () => {
    expect(contatoResumo(oportunidade({ ...COM_NOME, contact_name: 'Maria' }), new Map())).toMatch(/^- \*\*Prumo · Extensão do contrato\*\*/);
  });

  it('a instrução do servidor manda dizer Oportunidades e citar pela empresa', () => {
    const fonte = readFileSync('apps/mcp-prospeccao/src/index.ts', 'utf8');
    expect(fonte).toContain("'Oportunidades (este servidor) é o quadro comercial de ponta a ponta");
    expect(fonte).toContain('Cite cada oportunidade pela empresa, seguida do nome da oportunidade quando houver.');
    expect(fonte).not.toContain('use Prospecção, Ganho');
    expect(fonte).toContain("version: '1.6.0'");
  });
});
