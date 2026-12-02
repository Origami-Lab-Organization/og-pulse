import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LancamentoDoDas } from '@/types/impostos';

/**
 * PR #137 — "Corrigir" atualiza a linha original pelo `id`. Antes, o upsert por
 * (tenant_id, apuracao) criava outra linha quando a apuração mudava e deixava a antiga.
 * Um PostgREST falso grava cada chamada.
 */

type Chamada = [string, ...unknown[]];

const chamadas: Chamada[] = [];
let resposta: { error: { code: string; message: string } | null } = { error: null };

function construtor(tabela: string) {
  chamadas.push(['from', tabela]);
  const chain = {
    update: (...a: unknown[]) => (chamadas.push(['update', ...a]), chain),
    upsert: (...a: unknown[]) => (chamadas.push(['upsert', ...a]), chain),
    eq: (...a: unknown[]) => (chamadas.push(['eq', ...a]), chain),
    then: (resolve: (r: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(resposta).then(resolve, reject),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => construtor(tabela) },
}));

import { impostosService } from '@/services/impostosService';

const TENANT = 'tenant-1';
const ORIGINAL = { id: 'das-outubro', pdfPath: 'tenant-1/2026-10-1.pdf' };

const novembro: LancamentoDoDas = {
  apuracao: '2026-11',
  vencimento: '2026-12-20',
  valor: '6.000,00',
  receitaBruta: '100.000,00',
  aliquota: '',
  usarNosOrcamentos: false,
};

function nomes(): string[] {
  return chamadas.map((c) => c[0]);
}

describe('impostosService.salvar', () => {
  beforeEach(() => {
    chamadas.length = 0;
    resposta = { error: null };
  });

  it('corrigir atualiza a linha original pelo id, mesmo mudando a apuração', async () => {
    await impostosService.salvar(TENANT, novembro, null, ORIGINAL);

    expect(nomes()).not.toContain('upsert');
    const update = chamadas.find((c) => c[0] === 'update')!;
    expect(update[1]).toMatchObject({ apuracao: '2026-11-01', aliquota_efetiva: 6, pdf_path: ORIGINAL.pdfPath });
    expect(chamadas).toContainEqual(['eq', 'id', ORIGINAL.id]);
    expect(chamadas).toContainEqual(['eq', 'tenant_id', TENANT]);
  });

  it('apuração que já tem outro DAS: recusa com frase para a tela', async () => {
    resposta = { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };

    await expect(impostosService.salvar(TENANT, novembro, null, ORIGINAL)).rejects.toThrow(
      'Já existe um DAS de Novembro/2026. Corrija aquele lançamento.',
    );
  });

  it('lançar um novo segue gravando um por apuração', async () => {
    await impostosService.salvar(TENANT, novembro, null, null);

    const upsert = chamadas.find((c) => c[0] === 'upsert')!;
    expect(upsert[2]).toEqual({ onConflict: 'tenant_id,apuracao' });
    expect(nomes()).not.toContain('update');
  });

  it('outro erro do banco sobe como veio', async () => {
    resposta = { error: { code: '42501', message: 'new row violates row-level security policy' } };

    await expect(impostosService.salvar(TENANT, novembro, null, ORIGINAL)).rejects.toMatchObject({ code: '42501' });
  });
});
