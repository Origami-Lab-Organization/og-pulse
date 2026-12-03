import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseFalso } from './supabaseFalso';
import { salvarBloqueado } from '@/lib/budget/salvarOrcamento';
import { INDICACAO_VAZIA } from '@/lib/budget/comissaoPorIndicacao';
import { NOVA_COMISSAO } from '@/lib/budget/custosDoOrcamento';
import type { ComissaoPaga } from '@/types/custosDoOrcamento';

/**
 * Comissão paga incompleta (sem beneficiário ou sem número) bate nos CHECK de `budget_comissoes`
 * (20261130150000). O formulário não salva com ela, e o service não apaga a lista gravada antes de
 * saber que a nova é válida (não há transação entre o delete e o insert).
 */

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { gravarComissoes } from '@/services/comissoesDoOrcamentoService';

const completa: ComissaoPaga = { tempId: 'c', beneficiario: 'parceiro', empresaId: 'pin', employeeId: null, forma: 'valor', percentual: 0, valor: 5000 };
const base = { abaixo: false, isAdmin: false, confirmado: false, formulario: 'fixed_scope', cargos: [], aoBater: null, indicacao: INDICACAO_VAZIA };

beforeEach(() => supabaseFalso.limpar());

describe('salvar com comissão paga incompleta', () => {
  it('a comissão nova (sem beneficiário e sem percentual) trava o salvar', () => {
    expect(salvarBloqueado({ ...base, comissoes: [completa, NOVA_COMISSAO()] })).toBe(true);
  });

  it('com todas completas, ou sem comissões, salva', () => {
    expect(salvarBloqueado({ ...base, comissoes: [completa] })).toBe(false);
    expect(salvarBloqueado({ ...base, comissoes: [] })).toBe(false);
  });
});

describe('gravarComissoes', () => {
  it('recusa a lista com incompleta sem apagar a gravada', async () => {
    await expect(gravarComissoes('b1', [completa, NOVA_COMISSAO()])).rejects.toThrow();
    expect(supabaseFalso.daTabela('budget_comissoes')).toHaveLength(0);
  });

  it('com a lista completa, apaga a antiga e insere a nova', async () => {
    await gravarComissoes('b1', [completa]);
    const consultas = supabaseFalso.daTabela('budget_comissoes');
    expect(consultas.map((c) => c.chamadas[0][0])).toEqual(['delete', 'insert']);
  });
});
