import { describe, expect, it } from 'vitest';
import {
  calcularComissaoPorIndicacao, camposDaIndicacao, colunasDaIndicacao, eComissaoPorIndicacao, indicacaoGravada,
  indicacaoIncompleta, INDICACAO_VAZIA, receitaDaIndicacao,
} from '@/lib/budget/comissaoPorIndicacao';
import { textoDasParcelas, valorDaParcela } from '@/lib/budget/parcelas';
import { combinaPercentual, formularioDoModelo, modelosOrcaveis } from '@/lib/budget/modeloDoOrcamento';
import { nomeSemCliente, oportunidadeDoOrcamento, salvarBloqueado } from '@/lib/budget/salvarOrcamento';
import type { ServiceRevenueModel } from '@/types/serviceRevenueModel';

const PIN_BRY = { empresaAtendidaId: 'bry', valorDoPleito: 5_000_000, percentualDoParceiro: 5, percentualDaOrigami: 20 };

describe('comissão por indicação (US-0062)', () => {
  it('cenário 1: R$ 5 mi × 5% × 20% = R$ 50.000,00, sem custo nem margem a aprovar', () => {
    expect(receitaDaIndicacao(PIN_BRY)).toBe(50_000);
    const c = calcularComissaoPorIndicacao(PIN_BRY);
    expect(c).toEqual(expect.objectContaining({ finalTotal: 50_000, totalCost: 0, laborCost: 0, effectiveMarginPercent: 100 }));
  });

  it('trunca no centavo', () => {
    expect(receitaDaIndicacao({ ...PIN_BRY, valorDoPleito: 1234.567, percentualDoParceiro: 100, percentualDaOrigami: 100 })).toBe(1234.56);
  });

  it('incompleta sem a empresa atendida ou sem receita; fora da indicação, nunca', () => {
    expect(indicacaoIncompleta('indication', { ...PIN_BRY, empresaAtendidaId: null })).toBe(true);
    expect(indicacaoIncompleta('indication', { ...PIN_BRY, percentualDaOrigami: 0 })).toBe(true);
    expect(indicacaoIncompleta('indication', PIN_BRY)).toBe(false);
    expect(indicacaoIncompleta('fixed_scope', INDICACAO_VAZIA)).toBe(false);
  });

  it('ao gravar: na indicação, sem equipe, custos nem comissões; fora dela, os campos vazios', () => {
    expect(camposDaIndicacao('indication', PIN_BRY)).toEqual({ ...PIN_BRY, roles: [], materials: [], suppliers: [], comissoes: [] });
    expect(camposDaIndicacao('fixed_scope', PIN_BRY)).toEqual({ empresaAtendidaId: null, valorDoPleito: null, percentualDoParceiro: null, percentualDaOrigami: null });
    expect(colunasDaIndicacao({})).toEqual({});
    expect(colunasDaIndicacao(PIN_BRY)).toEqual({ empresa_atendida_id: 'bry', valor_do_pleito: 5_000_000, percentual_do_parceiro: 5, percentual_da_origami: 20 });
    expect(indicacaoGravada({ empresa_atendida_id: 'bry', valor_do_pleito: 5_000_000, percentual_do_parceiro: 5, percentual_da_origami: 20 })).toEqual(PIN_BRY);
    expect(indicacaoGravada({})).toEqual(INDICACAO_VAZIA);
    expect(eComissaoPorIndicacao('indication')).toBe(true);
  });
});

describe('parcelas do escopo fixo (US-0059)', () => {
  it('parcelas iguais, truncadas no centavo', () => {
    expect(valorDaParcela(120_000, 6)).toBe(20_000);
    expect(valorDaParcela(100_000, 3)).toBe(33_333.33);
    expect(valorDaParcela(100, 0)).toBe(0);
  });

  it('texto "6 × R$ 20.000,00" só com número inteiro de parcelas', () => {
    const fmt = (v: number) => `R$ ${v}`;
    expect(textoDasParcelas(120_000, 6, fmt)).toBe('6 × R$ 20000');
    expect(textoDasParcelas(120_000, 1.5, fmt)).toBeNull();
    expect(textoDasParcelas(120_000, 0, fmt)).toBeNull();
  });
});

const modelo = (id: string, formas: string[], extra: Partial<ServiceRevenueModel> = {}) =>
  ({ id, serviceId: 's1', formas, isActive: true, ...extra }) as unknown as ServiceRevenueModel;

describe('modelo de receita decide o formulário (US-0058)', () => {
  it('uma forma, o formulário dela; combinado, só o escopo fixo + percentual', () => {
    expect(formularioDoModelo(modelo('a', ['fixed']))).toBe('fixed_scope');
    expect(formularioDoModelo(modelo('b', ['hourly']))).toBe('hourly');
    expect(formularioDoModelo(modelo('c', ['courtesy']))).toBe('no_revenue');
    expect(formularioDoModelo(modelo('d', ['success_fee', 'fixed']))).toBe('fixed_scope');
    expect(formularioDoModelo(modelo('e', ['fixed', 'hourly']))).toBeNull();
    expect(formularioDoModelo(modelo('f', ['recurring']))).toBeNull();
  });

  it('combina percentual só com mais de uma forma', () => {
    expect(combinaPercentual(modelo('d', ['fixed', 'success_fee']))).toBe(true);
    expect(combinaPercentual(modelo('x', ['success_fee']))).toBe(false);
    expect(combinaPercentual(undefined)).toBe(false);
  });

  it('orçáveis: do serviço, ativos (ou o já escolhido) e com formulário', () => {
    const lista = [
      modelo('a', ['fixed']),
      modelo('b', ['fixed'], { isActive: false }),
      modelo('c', ['fixed', 'hourly']),
      modelo('d', ['fixed'], { serviceId: 's2' }),
    ];
    expect(modelosOrcaveis(lista, 's1').map((m) => m.id)).toEqual(['a']);
    expect(modelosOrcaveis(lista, 's1', 'b').map((m) => m.id)).toEqual(['a', 'b']);
  });
});

describe('salvar o orçamento', () => {
  const base = { abaixo: false, isAdmin: false, confirmado: false, formulario: 'fixed_scope', cargos: [], aoBater: null, indicacao: INDICACAO_VAZIA, comissoes: [] };
  it('trava o admin sem confirmar a margem abaixo; o comercial salva e pede aprovação', () => {
    expect(salvarBloqueado({ ...base, abaixo: true, isAdmin: true })).toBe(true);
    expect(salvarBloqueado({ ...base, abaixo: true, isAdmin: true, confirmado: true })).toBe(false);
    expect(salvarBloqueado({ ...base, abaixo: true })).toBe(false);
  });
  it('trava a hora e a indicação incompletas', () => {
    expect(salvarBloqueado({ ...base, formulario: 'hourly' })).toBe(true);
    expect(salvarBloqueado({ ...base, formulario: 'indication' })).toBe(true);
  });
  it('sem cliente, o nome da empresa da Oportunidade; a Oportunidade do endereço ou a gravada', () => {
    expect(nomeSemCliente(undefined, { company: { name: 'Bry' } })).toBe('Bry');
    expect(nomeSemCliente('c1', { company: { name: 'Bry' } })).toBeUndefined();
    expect(oportunidadeDoOrcamento('p1', { prospect_id: 'p2' })).toBe('p1');
    expect(oportunidadeDoOrcamento(null, { prospect_id: 'p2' })).toBe('p2');
    expect(oportunidadeDoOrcamento(null, null)).toBeNull();
  });
});
