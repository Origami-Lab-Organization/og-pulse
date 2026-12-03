import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0092 nos serviços: o projeto do Ganho nasce do orçamento aceito (criar o projeto não aceita
 * mais o Rascunho), os orçamentos da Oportunidade trazem quando foram enviados, e voltar de Proposta
 * para Oportunidade qualificada não passa pelo BANT.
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
    order: async () => ({ data: [], error: null }),
  };
  return { supabase: { from: () => consulta, rpc: banco.rpc } };
});

const { oportunidade, evidencias } = vi.hoisted(() => ({
  oportunidade: { atual: null as unknown },
  evidencias: vi.fn(async () => []),
}));

vi.mock('@/services/prospectingTables', () => ({
  rpc: vi.fn(async () => ({ error: null })),
  tabela: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: oportunidade.atual, error: null }) }) }),
    update: (linha: unknown) => {
      banco.update(linha);
      return { eq: async () => ({ error: null }) };
    },
  }),
}));

vi.mock('@/services/bantService', () => ({ fetchEvidenciasBant: evidencias }));
vi.mock('@/lib/paginacao', () => ({ todasAsPaginas: vi.fn() }));

import { exigirOrcamentoAceito } from '@/services/estadoDoOrcamentoService';
import { fetchProspectBudgets } from '@/services/prospectDealService';
import { updateProspectStage } from '@/services/prospectService';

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
  it('trazem quando foram enviados (o Ganho aceita o Enviado mais recente)', async () => {
    await fetchProspectBudgets('p1');
    expect(String(banco.select.mock.calls[0][0])).toContain('enviado_em');
  });
});

describe('voltar de Proposta para Oportunidade qualificada', () => {
  it('não passa pelo BANT: é correção, como o banco', async () => {
    oportunidade.atual = { id: 'p1', stage: 'proposta' };

    await expect(updateProspectStage('p1', 'qualificado')).resolves.toBeUndefined();
    expect(banco.update).toHaveBeenCalledWith({ stage: 'qualificado' });
    expect(evidencias).not.toHaveBeenCalled();
  });

  it('avançar de Reunião feita continua passando pelo BANT', async () => {
    oportunidade.atual = { id: 'p1', stage: 'reuniao_feita' };

    await expect(updateProspectStage('p1', 'qualificado')).rejects.toThrow(/Nota comprovada/);
    expect(evidencias).toHaveBeenCalledWith('p1');
    expect(banco.update).not.toHaveBeenCalled();
  });
});
