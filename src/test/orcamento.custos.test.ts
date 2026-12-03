import { describe, expect, it } from 'vitest';
import {
  abasDaComposicao, categoriaDoCusto, comissaoAcimaDoMaximo, comissaoGravada, comissaoIncompleta, custoDasComissoes,
  custosDaCategoria, descricaoDoCusto, linhaDaComissao, materiaisDoCalculo, precisaDeAprovacao, separarComissoes,
  soAsComissoes, somaDosPercentuais, somaDosValores, totalDaCategoria, trocarCustos, valorDaComissao,
} from '@/lib/budget/custosDoOrcamento';
import { calculateBudgetTotals } from '@/types/budget';
import type { ComissaoPaga } from '@/types/custosDoOrcamento';

/** Custos e comissões pagas do orçamento (US-0063). */

const pct = (percentual: number): ComissaoPaga => ({ tempId: `p${percentual}`, beneficiario: 'pessoa', empresaId: null, employeeId: 'e', forma: 'percentual', percentual, valor: 0 });
const val = (valor: number): ComissaoPaga => ({ tempId: `v${valor}`, beneficiario: 'parceiro', empresaId: 'pin', employeeId: null, forma: 'valor', percentual: 0, valor });
const custos = [
  { tempId: 'm', description: 'Licença', value: 1000 },
  { tempId: 'v', description: 'Visita', value: 300, categoria: 'viagem' as const },
  { tempId: 'o', description: 'Coffee', value: 200, categoria: 'outros' as const },
];

describe('viagem e outros (cenário 1)', () => {
  it('categoria ausente é material; filtra, soma e troca por categoria', () => {
    expect(categoriaDoCusto({})).toBe('material');
    expect(custosDaCategoria(custos, ['viagem', 'outros']).map((m) => m.tempId)).toEqual(['v', 'o']);
    expect(totalDaCategoria(custos, ['viagem', 'outros'])).toBe(500);
    expect(trocarCustos(custos, [{ tempId: 'n', description: 'Hotel', value: 900, categoria: 'viagem' }], ['viagem', 'outros']).map((m) => m.tempId)).toEqual(['m', 'n']);
  });

  it('viagem e outros entram no markup como os materiais', () => {
    const c = calculateBudgetTotals([], custos, [], 1, 12, 14, 5, 20, 0);
    expect(c.totalCost).toBe(1500);
    expect(c.finalTotal).toBeCloseTo(1500 / 0.49, 6);
  });

  it('descrição com a categoria quando não é material', () => {
    expect(descricaoDoCusto(custos[0])).toBe('Licença');
    expect(descricaoDoCusto(custos[1])).toBe('Viagem · Visita');
  });
});

describe('comissões pagas (cenário 2)', () => {
  it('soma dos percentuais e dos valores; valor de cada uma sobre a receita', () => {
    const lista = [pct(2), pct(3), val(5000)];
    expect(somaDosPercentuais(lista)).toBe(5);
    expect(somaDosValores(lista)).toBe(5000);
    expect(valorDaComissao(pct(5), 200_000)).toBe(10_000);
    expect(valorDaComissao(val(5000), 200_000)).toBe(5000);
  });

  it('custo: no escopo fixo e na hora, só as em valor; no percentual, também as em % sobre a cheia; sem receita, nada', () => {
    const lista = [pct(5), val(5000)];
    expect(custoDasComissoes('fixed_scope', lista, 100_000)).toBe(5000);
    expect(custoDasComissoes('hourly', lista, 100_000)).toBe(5000);
    expect(custoDasComissoes('success_fee', lista, 100_000)).toBe(10_000);
    expect(custoDasComissoes('no_revenue', lista, 100_000)).toBe(0);
    expect(custoDasComissoes('indication', lista, 100_000)).toBe(0);
  });

  it('comissão em valor no custo dá a mesma margem que o markup: (custo + V) ÷ (1 − p)', () => {
    const materiais = materiaisDoCalculo([], 5000);
    const c = separarComissoes(calculateBudgetTotals([], materiais, [], 1, 12, 14, 5, 20, 0), 5000);
    expect(c.finalTotal).toBeCloseTo(5000 / 0.49, 6);
    expect(c.materialsTotal).toBe(0);
    expect(c.totalCost).toBe(5000);
    expect(soAsComissoes(materiais)).toHaveLength(1);
    expect(materiaisDoCalculo(undefined, 0)).toEqual([]);
  });

  it('acima do máximo: percentuais + valores convertidos sobre a receita', () => {
    expect(comissaoAcimaDoMaximo({ percentual: 3, valores: 4000, receita: 200_000, maximo: 5 })).toBe(false);
    expect(comissaoAcimaDoMaximo({ percentual: 3, valores: 6000, receita: 200_000, maximo: 5 })).toBe(true);
    expect(comissaoAcimaDoMaximo({ percentual: 6, valores: 0, receita: 0, maximo: 5 })).toBe(true);
    expect(comissaoAcimaDoMaximo({ percentual: 0, valores: 6000, receita: 0, maximo: 5 })).toBe(false);
  });

  it('aprovação do admin: margem abaixo do mínimo ou comissões acima do máximo; sem margem (cortesia), só a comissão', () => {
    expect(precisaDeAprovacao(19.9, 20, false)).toBe(true);
    expect(precisaDeAprovacao(20, 20, false)).toBe(false);
    expect(precisaDeAprovacao(25, 20, true)).toBe(true);
    expect(precisaDeAprovacao(null, 20, false)).toBe(false);
  });

  it('incompleta: sem beneficiário ou sem número', () => {
    expect(comissaoIncompleta({ ...pct(5), employeeId: null })).toBe(true);
    expect(comissaoIncompleta(pct(0))).toBe(true);
    expect(comissaoIncompleta(val(0))).toBe(true);
    expect(comissaoIncompleta(val(10))).toBe(false);
  });

  it('linha gravada leva só o beneficiário e o número da forma; volta igual', () => {
    const linha = linhaDaComissao('b1', { ...val(5000), employeeId: 'sobrou' });
    expect(linha).toEqual({ budget_id: 'b1', beneficiario: 'parceiro', empresa_id: 'pin', employee_id: null, forma: 'valor', percentual: null, valor: 5000 });
    expect(comissaoGravada({ ...linha, id: 'c1', created_at: '' })).toEqual({ tempId: 'c1', beneficiario: 'parceiro', empresaId: 'pin', employeeId: null, forma: 'valor', percentual: 0, valor: 5000 });
  });
});

describe('abas da composição', () => {
  const n = { cargos: 1, fornecedores: 2, materiais: custos, comissoes: 3 };
  it('escopo fixo: todas, com viagem e outros e comissões', () => {
    expect(abasDaComposicao('fixed_scope', n).map((a) => a.key)).toEqual(['roles', 'suppliers', 'materials', 'outros', 'comissoes']);
    expect(abasDaComposicao('fixed_scope', n).find((a) => a.key === 'outros')?.count).toBe(2);
  });
  it('hora: só a equipe e as comissões (US-0076, cenário 4)', () => {
    expect(abasDaComposicao('hourly', n).map((a) => a.key)).toEqual(['roles', 'comissoes']);
  });
  it('cortesia: sem viagem e outros nem comissões', () => {
    expect(abasDaComposicao('no_revenue', n).map((a) => a.key)).toEqual(['roles', 'suppliers', 'materials']);
  });
});
