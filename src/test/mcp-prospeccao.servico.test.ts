import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0091 — o MCP da Prospecção qualifica com o serviço, pela mesma regra da tela (TD-0022):
 * `move_contact_stage` manda a etapa e o serviço no mesmo UPDATE (`stageUpdate`), sem serviço o
 * banco recusa e a frase dele chega ao chat, `mark_contact_won` grava o serviço antes do Ganho (com o orçamento aceito, US-0092) e
 * `list_prospecting_options` lista os serviços ativos.
 */

type Resposta = { data?: unknown; error: { code?: string; message?: string } | null };

const banco = vi.hoisted(() => ({
  chamadas: [] as Array<{ tabela?: string; rpc?: string; mudanca?: unknown; args?: unknown }>,
  erroNoUpdate: null as Resposta['error'],
  tabelas: {} as Record<string, unknown[]>,
}));

vi.mock('../../apps/mcp-prospeccao/src/supabase', () => {
  const cliente = {
    from: (tabela: string) => ({
      update: (mudanca: unknown) => ({
        eq: async () => {
          banco.chamadas.push({ tabela, mudanca });
          return { error: banco.erroNoUpdate };
        },
      }),
      select: () => ({ eq: async () => ({ data: banco.tabelas[tabela] ?? [], error: null }) }),
    }),
    rpc: async (rpc: string, args: unknown) => {
      banco.chamadas.push({ rpc, args });
      return { error: null };
    },
  };
  return {
    getSupabase: async () => cliente,
    currentEmployee: async () => ({ employeeId: 'emp-1', tenantId: 't1', nome: 'Aline' }),
    PulseNotAuthenticatedError: class extends Error {},
  };
});

import { marcarGanho, moverEtapa, ProspeccaoError, servicosAtivos } from '../../apps/mcp-prospeccao/src/data';
import { servicosParaQualificar } from '../../apps/mcp-prospeccao/src/format';

beforeEach(() => {
  banco.chamadas = [];
  banco.erroNoUpdate = null;
  banco.tabelas = {};
});

describe('move_contact_stage com o serviço', () => {
  it('qualificar manda a etapa e o serviço no mesmo UPDATE', async () => {
    await moverEtapa('p1', 'qualificado', undefined, 's-lei');

    expect(banco.chamadas).toEqual([{ tabela: 'prospects', mudanca: { stage: 'qualificado', service_id: 's-lei' } }]);
  });

  it('com a data do fato, grava o serviço e depois move pela RPC', async () => {
    await moverEtapa('p1', 'qualificado', '2026-12-02', 's-lei');

    expect(banco.chamadas).toEqual([
      { tabela: 'prospects', mudanca: { service_id: 's-lei' } },
      { rpc: 'set_prospect_stage', args: { p_prospect_id: 'p1', p_stage: 'qualificado', p_occurred_on: '2026-12-02' } },
    ]);
  });

  it('sem serviço, a recusa do banco (PU001) chega ao chat com a frase dele', async () => {
    const frase = 'Escolha o serviço da Oportunidade para levá-la a Oportunidade qualificada.';
    banco.erroNoUpdate = { code: 'PU001', message: frase };

    const erro = await moverEtapa('p1', 'qualificado').catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ProspeccaoError);
    expect((erro as Error).message).toBe(frase);
    expect(banco.chamadas).toEqual([{ tabela: 'prospects', mudanca: { stage: 'qualificado' } }]);
  });
});

describe('mark_contact_won com o serviço', () => {
  it('grava o serviço antes do Ganho', async () => {
    // Desde a US-0092, o Ganho leva também o orçamento aceito.
    await marcarGanho('p1', '2026-12-03', 1000, 'e1', 's-mvp');

    expect(banco.chamadas).toEqual([
      { tabela: 'prospects', mudanca: { service_id: 's-mvp' } },
      { rpc: 'mark_prospect_won', args: { p_prospect_id: 'p1', p_won_on: '2026-12-03', p_value: 1000, p_budget_id: 'e1' } },
    ]);
  });

  it('sem serviço, só o Ganho (o banco decide se pode)', async () => {
    await marcarGanho('p1', '2026-12-03', null);

    expect(banco.chamadas).toEqual([
      { rpc: 'mark_prospect_won', args: { p_prospect_id: 'p1', p_won_on: '2026-12-03', p_value: null, p_budget_id: null } },
    ]);
  });
});

describe('list_prospecting_options com os serviços', () => {
  it('lista só os serviços ativos em linha ativa, como a tela', async () => {
    banco.tabelas = {
      services: [
        { id: 's-mvp', name: 'MVP', is_active: true, service_line_id: 'l-studio' },
        { id: 's-off', name: 'Desligado', is_active: false, service_line_id: 'l-studio' },
        { id: 's-velho', name: 'Velho', is_active: true, service_line_id: 'l-velha' },
      ],
      service_lines: [
        { id: 'l-studio', name: 'Studio de Produto', is_active: true },
        { id: 'l-velha', name: 'Antiga', is_active: false },
      ],
    };

    const lista = await servicosAtivos();

    expect(lista.map((s) => s.rotulo)).toEqual(['Studio de Produto › MVP']);
    expect(servicosParaQualificar(lista).join('\n')).toContain('- Studio de Produto › MVP — `s-mvp`');
  });

  it('sem serviço ativo, avisa que não se qualifica', () => {
    expect(servicosParaQualificar([])[0]).toContain('nenhum serviço ativo');
  });
});
