import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/toaster';
import { ChaveAtividadePadrao } from '@/types/atividadeInterna';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/**
 * US-0079 — integração de Configurações › Atividades internas.
 *
 * De verdade: a página, as duas abas (na URL), os diálogos, os hooks, o React Query e o lugar das ações.
 * Falsos: o cliente do Supabase (um banco em memória de `activity_types`, que recusa como o
 * gatilho do banco), a sessão, a lista de pessoas e o seletor de centro (um `<select>` nativo; o
 * do Radix tem teste próprio).
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'auth-admin' }, employee: { tenant_id: 'tenant-origami' }, can: () => true }),
}));
vi.mock('@/hooks/useEmployees', () => ({ useEmployees: () => ({ data: [] }) }));
vi.mock('@/components/costCenters/CostCenterSelect', () => ({
  CostCenterSelect: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <select aria-label="Centro de custo" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Selecione</option>
      <option value="cc-adm">Administrativo</option>
      <option value="cc-com">Comercial</option>
    </select>
  ),
}));
vi.mock('@/components/layout/AppLayout', async () => {
  const { ProvedorDasAcoesDaPagina, ReservaDasAcoes } = await import('@/components/layout/AcoesDaPagina');
  return {
    AppLayout: ({ title, children }: { title: string; children: ReactNode }) => (
      <ProvedorDasAcoesDaPagina>
        <header>
          <h1>{title}</h1>
          <ReservaDasAcoes />
        </header>
        <main>{children}</main>
      </ProvedorDasAcoesDaPagina>
    ),
  };
});

import AdminAtividades from '@/pages/AdminAtividades';

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

type Linha = Record<string, unknown>;
const CENTROS: Record<string, string> = { 'cc-adm': 'Administrativo', 'cc-com': 'Comercial' };

function linha(id: string, name: string, atividade_padrao: ChaveAtividadePadrao | null, extra: Linha = {}): Linha {
  return {
    id, tenant_id: 'tenant-origami', name, description: null, cost_center_id: 'cc-adm', applies_to_all: true,
    is_active: true, atividade_padrao, created_at: '', updated_at: '', activity_type_employees: [], ...extra,
  };
}

const banco = vi.hoisted(() => ({ linhas: [] as Record<string, unknown>[], recusa: null as null | { code: string; message: string } }));

/** Recusa como o gatilho `trg_activity_types_guarda_padrao`: padrão não se renomeia nem se exclui. */
function recusaDaGuarda(alvo: Linha | undefined, mudanca: Linha | null): { code: string; message: string } | null {
  if (!alvo?.atividade_padrao) return null;
  if (!mudanca) return { code: 'PU001', message: 'Atividade padrão do Pulse não se exclui. Desligue-a se a empresa não usa.' };
  if ('name' in mudanca && mudanca.name !== alvo.name) {
    return { code: 'PU001', message: 'O nome da atividade padrão do Pulse não muda. Nela mudam só o ligado, o centro de custo e quem lança.' };
  }
  return null;
}

function responderAtividades(consulta: Parameters<typeof chamadasDe>[0]) {
  const id = chamadasDe(consulta, 'eq')[0]?.[1];
  const alvo = banco.linhas.find((l) => l.id === id);
  const [insercao] = chamadasDe(consulta, 'insert')[0] ?? [];
  const [mudanca] = chamadasDe(consulta, 'update')[0] ?? [];
  if (insercao) {
    const nova = linha(`nova-${banco.linhas.length}`, '', null, (insercao as Linha[])[0]);
    banco.linhas.push(nova);
    return { data: nova };
  }
  if (mudanca) {
    const erro = recusaDaGuarda(alvo, mudanca as Linha);
    if (erro) return { error: erro };
    Object.assign(alvo ?? {}, mudanca);
    return { data: null };
  }
  if (chamadasDe(consulta, 'delete').length) {
    const erro = banco.recusa ?? recusaDaGuarda(alvo, null);
    if (erro) return { error: erro };
    banco.linhas = banco.linhas.filter((l) => l !== alvo);
    return { data: null };
  }
  return { data: banco.linhas.map((l) => ({ ...l, cost_centers: { name: CENTROS[l.cost_center_id as string] } })) };
}

function OndeEstou() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="endereco">{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Voltar do navegador
      </button>
    </>
  );
}

const PADRAO = '/configuracoes/atividades';
const DA_EMPRESA = '/configuracoes/atividades?aba=empresa';

function abrir(endereco = PADRAO) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[endereco]}>
        <Routes>
          <Route path="/configuracoes/atividades" element={<AdminAtividades />} />
        </Routes>
        <OndeEstou />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const aba = (nome: string) => screen.getByRole('tab', { name: nome });
// O Radix ativa a aba no mousedown (o clique do navegador começa por ele).
const abrirAba = (nome: string) => fireEvent.mouseDown(aba(nome), { button: 0 });
const painel = () => screen.getByRole('tabpanel');
const endereco = () => screen.getByTestId('endereco').textContent;
const carregada = (nome: string) => screen.findByText(nome, { selector: 'p' });
const linhaDe = (nome: string) => screen.getByText(nome, { selector: 'p' }).closest('tr') as HTMLElement;

beforeEach(() => {
  supabaseFalso.limpar();
  banco.recusa = null;
  banco.linhas = [
    linha('adm', 'Administrativo', ChaveAtividadePadrao.ADMINISTRATIVO),
    linha('com', 'Comercial', ChaveAtividadePadrao.COMERCIAL, { cost_center_id: 'cc-com' }),
    linha('mkt', 'Marketing', ChaveAtividadePadrao.MARKETING, { cost_center_id: 'cc-com' }),
    linha('ate', 'Atestado Médico', ChaveAtividadePadrao.ATESTADO_MEDICO),
    linha('fer', 'Férias', ChaveAtividadePadrao.FERIAS, { is_active: false }),
    linha('hack', 'Hackaton', null),
    linha('rh', 'RH/DP', null),
  ];
  supabaseFalso.responder('activity_types', responderAtividades);
});

describe('duas abas, como em Perfis de acesso', () => {
  it('Padrão do Pulse | Da empresa, em linha própria; abre em Padrão do Pulse, com as 5', async () => {
    abrir();
    await carregada('Comercial');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Padrão do Pulse', 'Da empresa']);
    expect(aba('Padrão do Pulse')).toHaveAttribute('aria-selected', 'true');
    for (const nome of ['Administrativo', 'Comercial', 'Marketing', 'Atestado Médico', 'Férias']) {
      expect(within(painel()).getByText(nome, { selector: 'p' })).toBeInTheDocument();
    }
    expect(screen.queryByText('Hackaton')).toBeNull();
    // A aba já diz o que é: o cartão não repete o título.
    expect(screen.queryByRole('heading', { name: 'Padrão do Pulse' })).toBeNull();
    expect(endereco()).toBe('');
  });

  it('a aba Da empresa mostra as personalizadas e fica na URL; o voltar do navegador respeita', async () => {
    abrir();
    await carregada('Comercial');
    abrirAba('Da empresa');
    expect(endereco()).toBe('?aba=empresa');
    expect(await within(painel()).findByText('Hackaton')).toBeInTheDocument();
    expect(within(painel()).getByText('RH/DP')).toBeInTheDocument();
    expect(within(painel()).queryByText('Comercial', { selector: 'p' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Da empresa' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar do navegador' }));
    expect(endereco()).toBe('');
    expect(aba('Padrão do Pulse')).toHaveAttribute('aria-selected', 'true');
    expect(await carregada('Comercial')).toBeInTheDocument();
  });

  it('o link direto com ?aba=empresa abre a aba Da empresa', async () => {
    abrir(DA_EMPRESA);
    expect(await carregada('Hackaton')).toBeInTheDocument();
    expect(aba('Da empresa')).toHaveAttribute('aria-selected', 'true');
  });

  it('valor estranho em ?aba= abre Padrão do Pulse', async () => {
    abrir('/configuracoes/atividades?aba=outra');
    expect(await carregada('Comercial')).toBeInTheDocument();
    expect(aba('Padrão do Pulse')).toHaveAttribute('aria-selected', 'true');
  });

  it('"Nova atividade" fica à direita da linha das abas, um só, visível nas duas', async () => {
    abrir();
    await carregada('Comercial');
    const linhaDasAbas = screen.getByRole('tablist').parentElement as HTMLElement;
    expect(within(linhaDasAbas).getByRole('button', { name: 'Nova atividade' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Nova atividade' })).toHaveLength(1);
    abrirAba('Da empresa');
    await carregada('Hackaton');
    expect(within(linhaDasAbas).getByRole('button', { name: 'Nova atividade' })).toBeInTheDocument();
  });
});

describe('padrão do Pulse', () => {
  it('tem a chave de ligar e o editar; não tem excluir', async () => {
    abrir();
    await carregada('Comercial');
    const comercial = within(linhaDe('Comercial'));
    expect(comercial.getByRole('switch', { name: 'Comercial ativa' })).toBeChecked();
    expect(comercial.getByRole('button', { name: 'Editar Comercial' })).toBeInTheDocument();
    expect(comercial.queryByRole('button', { name: /Excluir/ })).toBeNull();
  });

  it('desligar e religar grava só o ligado', async () => {
    abrir();
    await carregada('Comercial');
    fireEvent.click(within(linhaDe('Férias')).getByRole('switch', { name: 'Férias ativa' }));
    await waitFor(() => expect(banco.linhas.find((l) => l.id === 'fer')?.is_active).toBe(true));
    const mudanca = chamadasDe(supabaseFalso.daTabela('activity_types').find((c) => chamadasDe(c, 'update').length), 'update')[0][0];
    expect(Object.keys(mudanca as Linha).sort()).toEqual(['is_active', 'updated_at']);
  });

  it('editar mostra só centro de custo e quem lança, sem o nome; salvar não manda o nome', async () => {
    abrir();
    await carregada('Comercial');
    fireEvent.click(screen.getByRole('button', { name: 'Editar Administrativo' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Administrativo' });
    expect(within(dialogo).queryByLabelText(/Nome/)).toBeNull();
    expect(within(dialogo).queryByLabelText('Descrição')).toBeNull();
    fireEvent.change(within(dialogo).getByLabelText('Centro de custo'), { target: { value: 'cc-com' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(banco.linhas.find((l) => l.id === 'adm')?.cost_center_id).toBe('cc-com'));
    const mudanca = chamadasDe(supabaseFalso.daTabela('activity_types').find((c) => chamadasDe(c, 'update').length), 'update')[0][0] as Linha;
    expect(mudanca).not.toHaveProperty('name');
    expect(mudanca).toMatchObject({ cost_center_id: 'cc-com', applies_to_all: true });
  });
});

describe('da empresa', () => {
  it('"Nova atividade" na aba Padrão do Pulse cria uma da empresa e leva à aba Da empresa, com a nova', async () => {
    abrir();
    await carregada('Comercial');
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Nova atividade' });
    fireEvent.change(within(dialogo).getByLabelText('Nome*'), { target: { value: 'Treinamento' } });
    fireEvent.change(within(dialogo).getByLabelText('Centro de custo'), { target: { value: 'cc-adm' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(aba('Da empresa')).toHaveAttribute('aria-selected', 'true'));
    expect(endereco()).toBe('?aba=empresa');
    expect(await within(painel()).findByText('Treinamento')).toBeInTheDocument();
    abrirAba('Padrão do Pulse');
    await carregada('Comercial');
    expect(within(painel()).queryByText('Treinamento')).toBeNull();
  });

  it('não cria da empresa com o nome de uma padrão', async () => {
    abrir(DA_EMPRESA);
    await carregada('Hackaton');
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Nova atividade' });
    fireEvent.change(within(dialogo).getByLabelText('Nome*'), { target: { value: 'férias' } });
    fireEvent.change(within(dialogo).getByLabelText('Centro de custo'), { target: { value: 'cc-adm' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Criar' }));
    expect(await within(dialogo).findByText('Férias já é uma atividade padrão do Pulse.')).toBeInTheDocument();
    expect(supabaseFalso.daTabela('activity_types').some((c) => chamadasDe(c, 'insert').length)).toBe(false);
  });

  it('excluir pede confirmação com o botão vermelho e tira da lista', async () => {
    abrir(DA_EMPRESA);
    await carregada('Hackaton');
    fireEvent.click(within(linhaDe('Hackaton')).getByRole('button', { name: 'Excluir Hackaton' }));
    const confirmar = await screen.findByRole('alertdialog');
    const excluir = within(confirmar).getByRole('button', { name: 'Excluir' });
    expect(excluir).toHaveClass('bg-destructive');
    expect(banco.linhas.some((l) => l.id === 'hack')).toBe(true);
    fireEvent.click(excluir);
    await waitFor(() => expect(screen.queryByText('Hackaton', { selector: 'p' })).toBeNull());
  });
});

describe('erro do banco', () => {
  it('a recusa PU001 aparece com a frase do banco', async () => {
    banco.recusa = { code: 'PU001', message: 'Atividade padrão do Pulse não se exclui. Desligue-a se a empresa não usa.' };
    abrir(DA_EMPRESA);
    await carregada('Hackaton');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Hackaton' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Atividade padrão do Pulse não se exclui. Desligue-a se a empresa não usa.')).toBeInTheDocument();
    expect(linhaDe('Hackaton')).toBeInTheDocument();
  });

  it('erro técnico não mostra o texto cru do Postgres', async () => {
    banco.recusa = { code: 'XX000', message: 'function public.algo(uuid) does not exist' };
    abrir(DA_EMPRESA);
    await carregada('Hackaton');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Hackaton' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeInTheDocument();
    expect(screen.queryByText(/does not exist/)).toBeNull();
  });
});
