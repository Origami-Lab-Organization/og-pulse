import { describe, expect, it } from 'vitest';
import {
  aoBaterOTetoGravado, calcularCobrancaPorHora, camposDaCobrancaPorHora, cargoDaHoraGravado, cobrancaPorHoraIncompleta,
  colunaDoTeto, colunasDaHora, custoMensalDoPiso, divisorDoMarkup, eCobrancaPorHora, horasDigitadas, nomeDoCargo,
  pisoAcimaDoTeto, precoDaHora, precoEnviado, receitaMensalDoPiso,
} from '@/lib/budget/cobrancaPorHora';
import { AO_BATER_O_TETO } from '@/lib/budget/cobrancaPorHora.constants';
import type { BudgetRoleInput } from '@/types/budget';

/** Cobrança por hora pelo Custo da Hora (US-0061, revista na US-0076), com os números da história. */

const MARKUP = { impostos: 14, administrativas: 12, comissao: 5, margem: 20 };
const dev = (extra: Partial<BudgetRoleInput> = {}): BudgetRoleInput => ({
  tempId: 'd', roleRateId: 'rr', roleName: 'Desenvolvedor', seniority: 'pleno', hourlyRate: 120, months: [], pisoHorasMes: 80, tetoHorasMes: 100, ...extra,
});
const calcular = (cargos: BudgetRoleInput[], margem = 20, meses = 6) =>
  calcularCobrancaPorHora({ cargos, materiais: [], fornecedores: [], meses, administrativas: 12, impostos: 14, comissao: 5, margem });

describe('preço da hora', () => {
  it('divisor do markup: 1 − 51% = 0,49', () => {
    expect(divisorDoMarkup(MARKUP)).toBeCloseTo(0.49, 10);
  });

  it('cenário 1: Custo da Hora R$ 120 com 51% → R$ 244,90 (sobe ao centavo)', () => {
    expect(precoDaHora(120, divisorDoMarkup(MARKUP))).toBe(244.9);
  });

  it('cenário 2: margem de 25% → R$ 120 ÷ 0,44 = R$ 272,73', () => {
    expect(precoDaHora(120, divisorDoMarkup({ ...MARKUP, margem: 25 }))).toBe(272.73);
  });

  it('preço exato não sobe; sem markup possível, o próprio custo', () => {
    expect(precoDaHora(100, 0.5)).toBe(200);
    expect(precoDaHora(120, 0)).toBe(120);
    expect(precoDaHora(120, -0.1)).toBe(120);
  });

  it('cenário 5: desconto de R$ 4,90 → R$ 240,00; nunca negativo', () => {
    const divisor = divisorDoMarkup(MARKUP);
    expect(precoEnviado(dev({ descontoHora: 4.9 }), divisor)).toBe(240);
    expect(precoEnviado(dev({ descontoHora: 1000 }), divisor)).toBe(0);
    expect(precoEnviado(dev(), divisor)).toBe(244.9);
  });
});

describe('receita, custo e margem', () => {
  it('receita e custo do piso por mês', () => {
    const divisor = divisorDoMarkup(MARKUP);
    expect(receitaMensalDoPiso([dev()], divisor)).toBe(80 * 244.9);
    expect(custoMensalDoPiso([dev(), dev({ hourlyRate: 50, pisoHorasMes: null })])).toBe(80 * 120);
  });

  it('cenário 3: 80 × R$ 244,90 × 6 = R$ 117.552,00, com a margem informada (20%)', () => {
    const c = calcular([dev()]);
    expect(c.finalTotal).toBeCloseTo(117_552, 6);
    expect(c.sellingPrice).toBeCloseTo(117_552, 6);
    expect(c.discount).toBeCloseTo(0, 6);
    expect(c.laborCost).toBe(57_600);
    expect(c.effectiveMarginPercent).toBeGreaterThanOrEqual(20);
    expect(c.effectiveMarginPercent).toBeLessThan(20.01);
  });

  it('cenário 5: com desconto, R$ 115.200,00, e a margem cai abaixo da informada', () => {
    const c = calcular([dev({ descontoHora: 4.9 })]);
    expect(c.finalTotal).toBeCloseTo(115_200, 6);
    expect(c.discount).toBeCloseTo(117_552 - 115_200, 6);
    expect(c.effectiveMarginPercent).toBeLessThan(20);
  });

  it('cenário 4: fornecedores e materiais não entram; só o custo das comissões pagas', () => {
    const c = calcularCobrancaPorHora({
      cargos: [dev()], meses: 6, ...MARKUP,
      fornecedores: [{ tempId: 'f', name: 'AWS', description: '', monthlyValue: 1000 }],
      materiais: [{ tempId: 'm', description: 'Licença', value: 500 }, { tempId: 'comissoes-pagas', description: 'Comissões pagas', value: 1000 }],
    });
    expect(c.suppliersTotal).toBe(0);
    expect(c.materialsTotal).toBe(1000);
    expect(c.totalCost).toBe(57_600 + 1000);
  });

  it('cargo sem piso não gera receita nem custo', () => {
    const c = calcular([dev({ pisoHorasMes: null })]);
    expect(c.finalTotal).toBe(0);
    expect(c.effectiveMarginPercent).toBe(0);
  });
});

describe('piso, teto e o combinado', () => {
  it('piso acima do teto trava; sem um dos dois, não', () => {
    expect(pisoAcimaDoTeto(dev({ pisoHorasMes: 120, tetoHorasMes: 100 }))).toBe(true);
    expect(pisoAcimaDoTeto(dev({ pisoHorasMes: 100, tetoHorasMes: 100 }))).toBe(false);
    expect(pisoAcimaDoTeto(dev({ tetoHorasMes: null }))).toBe(false);
  });

  it('incompleta: sem o combinado do teto ou com piso acima do teto; fora da hora, nunca', () => {
    expect(cobrancaPorHoraIncompleta('hourly', [dev()], null)).toBe(true);
    expect(cobrancaPorHoraIncompleta('hourly', [dev({ pisoHorasMes: 200 })], AO_BATER_O_TETO.BLOQUEAR)).toBe(true);
    expect(cobrancaPorHoraIncompleta('hourly', [dev()], AO_BATER_O_TETO.BLOQUEAR)).toBe(false);
    expect(cobrancaPorHoraIncompleta('fixed_scope', [dev()], null)).toBe(false);
  });

  it('o combinado gravado só vale se for conhecido', () => {
    expect(aoBaterOTetoGravado('lancar_cobrando')).toBe(AO_BATER_O_TETO.LANCAR_COBRANDO);
    expect(aoBaterOTetoGravado('outro')).toBeNull();
    expect(aoBaterOTetoGravado(null)).toBeNull();
  });

  it('horas digitadas: vazio = não informado; negativo vira zero', () => {
    expect(horasDigitadas(' ')).toBeNull();
    expect(horasDigitadas('-3')).toBe(0);
    expect(horasDigitadas('40')).toBe(40);
    expect(horasDigitadas('abc')).toBe(0);
  });
});

describe('ao gravar', () => {
  it('na hora, cada cargo grava o preço enviado como tarifa, e vai sem fornecedores e materiais', () => {
    const campos = camposDaCobrancaPorHora('hourly', [dev({ descontoHora: 4.9 })], AO_BATER_O_TETO.BLOQUEAR, MARKUP);
    expect(campos.roles[0].tarifa).toBe(240);
    expect(campos).toEqual(expect.objectContaining({ aoBaterOTeto: 'bloquear', suppliers: [], materials: [] }));
  });

  it('fora da hora, os cargos vão sem tarifa, desconto, piso e teto, e sem o combinado', () => {
    const campos = camposDaCobrancaPorHora('fixed_scope', [dev({ tarifa: 10, descontoHora: 1 })], AO_BATER_O_TETO.BLOQUEAR, MARKUP);
    expect(campos.roles[0]).toEqual(expect.objectContaining({ tarifa: null, descontoHora: null, pisoHorasMes: null, tetoHorasMes: null }));
    expect(campos.aoBaterOTeto).toBeNull();
    expect(campos).not.toHaveProperty('suppliers');
  });

  it('colunas do cargo e do teto; o cargo gravado volta com os mesmos campos', () => {
    expect(colunasDaHora({ tarifa: 240, descontoHora: null, pisoHorasMes: 80, tetoHorasMes: 100 })).toEqual({ tarifa: 240, desconto_hora: 0, piso_horas_mes: 80, teto_horas_mes: 100 });
    expect(cargoDaHoraGravado({ tarifa: 240, desconto_hora: 4.9, piso_horas_mes: 80 })).toEqual({ tarifa: 240, descontoHora: 4.9, pisoHorasMes: 80, tetoHorasMes: null });
    expect(colunaDoTeto({})).toEqual({});
    expect(colunaDoTeto({ aoBaterOTeto: null })).toEqual({ ao_bater_o_teto: null });
  });

  it('nome do cargo com o rótulo da senioridade', () => {
    expect(nomeDoCargo('Dev', 'pleno', [{ value: 'pleno', label: 'Pleno' }])).toBe('Dev (Pleno)');
    expect(nomeDoCargo('Dev', 'x', [])).toBe('Dev (x)');
    expect(eCobrancaPorHora('hourly')).toBe(true);
    expect(eCobrancaPorHora(null)).toBe(false);
  });
});
