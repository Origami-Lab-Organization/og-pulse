import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0081 — Guias do DAS no SeletorDeAno: a regra única, do primeiro DAS lançado até o atual + 3. Tudo de verdade (cartão, seletor, hooks, React Query,
 * serviço), menos o cliente do Supabase (PostgREST falso) e a sessão (`useAuth`).
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'auth-rafael' }, employee: { tenant_id: 'tenant-origami' }, can: () => true }),
}));

import { GuiasDoDas } from '@/components/financeiro/GuiasDoDas';
import { supabaseFalso } from './supabaseFalso';

Element.prototype.scrollIntoView ??= () => {};

const ANO = new Date().getFullYear();

const das = (apuracao: string, valor: number) => ({
  id: apuracao,
  apuracao,
  vencimento: null,
  valor,
  receita_bruta: valor * 10,
  aliquota_efetiva: 10,
  pdf_path: null,
});

/** Os DAS lançados: o primeiro em março de dois anos atrás; nenhum no ano passado. */
const LANCADOS = [das(`${ANO - 2}-03-01`, 100), das(`${ANO}-01-01`, 300), das(`${ANO}-02-01`, 310)];

type Consulta = { chamadas: unknown[][] };
const argumento = (consulta: Consulta, metodo: string) => consulta.chamadas.find((c) => c[0] === metodo)?.[2] as string | undefined;

function responderDas(consulta: Consulta) {
  if (consulta.chamadas.some((c) => c[0] === 'maybeSingle')) return { data: { apuracao: LANCADOS[0].apuracao } };
  const de = argumento(consulta, 'gte') ?? '';
  const ate = argumento(consulta, 'lte') ?? '';
  return { data: LANCADOS.filter((l) => l.apuracao >= de && l.apuracao <= ate).reverse() };
}

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GuiasDoDas podeEditar={false} onEditar={() => undefined} />
    </QueryClientProvider>,
  );
}

const linhas = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);
const lista = () => screen.getByRole('combobox', { name: 'Ano' });

beforeEach(() => {
  supabaseFalso.limpar();
  supabaseFalso.responder('das_do_mes', responderDas);
});

const escolher = (ano: number) => {
  fireEvent.keyDown(lista(), { key: 'Enter' });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: String(ano) }));
};

describe('Guias do DAS no SeletorDeAno', () => {
  it('abre no ano atual, só com a lista (sem setas), e as guias dele', async () => {
    abrir();
    await waitFor(() => expect(linhas()).toEqual([`Fevereiro/${ANO}`, `Janeiro/${ANO}`]));
    expect(lista()).toHaveTextContent(String(ANO));
    expect(lista()).toHaveClass('h-9');
    expect(screen.queryByRole('button', { name: /Ano anterior|Próximo ano/ })).toBeNull();
  });

  it('a lista vai do primeiro ano com DAS até o atual + 3, do mais recente para trás', async () => {
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
    await waitFor(() => {
      fireEvent.keyDown(lista(), { key: 'Enter' });
      expect(within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)).toEqual(
        [ANO + 3, ANO + 2, ANO + 1, ANO, ANO - 1, ANO - 2].map(String),
      );
    });
  });

  it('escolher outro ano na lista muda as guias mostradas', async () => {
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
    await waitFor(() => {
      fireEvent.keyDown(lista(), { key: 'Enter' });
      expect(within(screen.getByRole('listbox')).getByRole('option', { name: String(ANO - 2) })).toBeInTheDocument();
    });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: String(ANO - 2) }));
    await waitFor(() => expect(linhas()).toEqual([`Março/${ANO - 2}`]));
    expect(lista()).toHaveTextContent(String(ANO - 2));

    escolher(ANO - 1);
    expect(await screen.findByText(`Nenhum DAS em ${ANO - 1}`)).toBeInTheDocument();

    escolher(ANO);
    await waitFor(() => expect(linhas()).toEqual([`Fevereiro/${ANO}`, `Janeiro/${ANO}`]));
  });
});
