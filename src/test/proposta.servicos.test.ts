import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0092 nos serviços: o projeto do Ganho nasce do orçamento aceito (criar o projeto não aceita
 * mais o Rascunho), os orçamentos da Oportunidade trazem quando foram enviados e o estado da versão
 * anterior (para o aviso), o Ganho leva o orçamento escolhido, o Desfazer Ganho volta para Proposta
 * e, sem volta de Proposta (03/12/2026), ir para a qualificada passa pelo BANT.
 */

const { banco } = vi.hoisted(() => ({
  banco: {
    rpc: vi.fn(async () => ({ data: null, error: null })),
    select: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  const consulta = {
    select: (...args: unknown[]) => {
      banco.select(...args);
      return consulta;
    },
    eq: () => consulta,
    in: () => consulta,
    order: async () => ({ data: [], error: null }),
  };
  return { supabase: { from: () => consulta, rpc: banco.rpc } };
});

const { oportunidade, evidencias, rpcDaProspeccao } = vi.hoisted(() => ({
  oportunidade: { atual: null as unknown, depois: 'proposta' },
  evidencias: vi.fn(async () => []),
  rpcDaProspeccao: vi.fn(async () => ({ error: null })),
}));

vi.mock('@/services/prospectingTables', () => ({
  rpc: rpcDaProspeccao,
  tabela: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: oportunidade.atual, error: null }) }) }),
    update: (linha: unknown) => {
      banco.update(linha);
      const feito = Promise.resolve({ error: null });
      return {
        eq: () =>
          Object.assign(feito, {
            select: () => ({ single: async () => ({ data: { stage: oportunidade.depois }, error: null }) }),
          }),
      };
    },
  }),
}));

vi.mock('@/services/bantService', () => ({ fetchEvidenciasBant: evidencias }));
vi.mock('@/lib/paginacao', () => ({ todasAsPaginas: vi.fn() }));

import { exigirOrcamentoAceito } from '@/services/estadoDoOrcamentoService';
import { fetchOrcamentosDasPropostas, fetchProspectBudgets } from '@/services/prospectDealService';
import { desfazerGanho, markProspectWon, updateProspectStage } from '@/services/prospectService';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('o projeto do Ganho nasce do orçamento aceito', () => {
  it('Aceito passa (e o antigo "active" também)', () => {
    expect(() => exigirOrcamentoAceito({ status: 'approved' })).not.toThrow();
    expect(() => exigirOrcamentoAceito({ status: 'active' })).not.toThrow();
  });

  it('Rascunho e Enviado não: criar o projeto não aceita o orçamento', () => {
    expect(() => exigirOrcamentoAceito({ status: 'draft' })).toThrow(/ainda não foi aceito/);
    expect(() => exigirOrcamentoAceito({ status: 'sent' })).toThrow(/ainda não foi aceito/);
    expect(banco.rpc).not.toHaveBeenCalled();
  });
});

describe('os orçamentos da Oportunidade', () => {
  it('trazem quando foram enviados, as condições (para o Ganho conferir) e o estado da versão anterior', async () => {
    await fetchProspectBudgets('p1');
    const colunas = String(banco.select.mock.calls[0][0]);
    for (const coluna of ['enviado_em', 'estado_da_versao_anterior', 'billing_type', 'parcelas', 'duration_months']) {
      expect(colunas).toContain(coluna);
    }
  });

  it('o quadro lê o estado dos orçamentos das Oportunidades, para o aviso do card', async () => {
    await fetchOrcamentosDasPropostas(['p1', 'p2']);
    expect(String(banco.select.mock.calls[0][0])).toBe('prospect_id, status, estado_da_versao_anterior');
  });
});

describe('o Ganho com o orçamento escolhido', () => {
  it('manda o orçamento que o cliente aceitou', async () => {
    await markProspectWon('p1', '2026-12-03', 900, 'o2');
    expect(rpcDaProspeccao).toHaveBeenCalledWith('mark_prospect_won', {
      p_prospect_id: 'p1',
      p_won_on: '2026-12-03',
      p_value: 900,
      p_budget_id: 'o2',
    });
  });

  it('sem escolha, manda nulo: o banco usa o já Aceito ou o único Enviado', async () => {
    await markProspectWon('p1', '2026-12-03', 500);
    expect(rpcDaProspeccao).toHaveBeenCalledWith('mark_prospect_won', expect.objectContaining({ p_budget_id: null }));
  });
});

describe('Desfazer Ganho', () => {
  it('pede Proposta e devolve a etapa em que o banco deixou', async () => {
    oportunidade.depois = 'proposta';
    await expect(desfazerGanho('p1')).resolves.toBe('proposta');
    expect(banco.update).toHaveBeenCalledWith({ stage: 'proposta' });
  });

  it('o Ganho antigo, sem orçamento, o banco leva para a qualificada', async () => {
    oportunidade.depois = 'qualificado';
    await expect(desfazerGanho('p1')).resolves.toBe('qualificado');
  });
});

describe('de Proposta não se volta para a qualificada', () => {
  it('o pedido passa pelo BANT como um avanço (e o banco recusa a volta)', async () => {
    oportunidade.atual = { id: 'p1', stage: 'proposta' };

    await expect(updateProspectStage('p1', 'qualificado')).rejects.toThrow(/Nota comprovada/);
    expect(evidencias).toHaveBeenCalledWith('p1');
    expect(banco.update).not.toHaveBeenCalled();
  });

  it('avançar de Reunião feita continua passando pelo BANT', async () => {
    oportunidade.atual = { id: 'p1', stage: 'reuniao_feita' };

    await expect(updateProspectStage('p1', 'qualificado')).rejects.toThrow(/Nota comprovada/);
    expect(evidencias).toHaveBeenCalledWith('p1');
    expect(banco.update).not.toHaveBeenCalled();
  });
});
