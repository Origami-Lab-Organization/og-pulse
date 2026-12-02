import { describe, expect, it } from 'vitest';
import {
  aditivoIncompleto, despesasDoOrcamento, detalheDoAditivo, entradaDoAditivo, FORMULARIO_VAZIO, margemDoAditivo,
  parcelasSugeridas, podeRegistrarAditivo, valorDaParcelaCombinada, valorDoAditivo,
} from '@/lib/projetos/aditivo';
import type { FormularioDoAditivo, ProjetoDoAditivo } from '@/types/aditivo';

/** Aditivo do orçamento (US-0064). A divisão entre as parcelas a receber é do banco (registrar_aditivo). */

const projeto: ProjetoDoAditivo = {
  id: 'proj', budget_id: 'b1',
  installments: [
    { installment_number: 2, due_date: '2026-11-10', value: 20_000 },
    { installment_number: 3, due_date: '2026-12-10', value: 20_000 },
    { installment_number: 1, due_date: '2026-10-10', value: 20_000 },
  ],
};
const form = (extra: Partial<FormularioDoAditivo>): FormularioDoAditivo => ({ ...FORMULARIO_VAZIO, motivo: 'Escopo novo', ...extra });

describe('aditivo com mais prazo (cenário 1c)', () => {
  it('as parcelas novas valem o combinado no orçamento (total ÷ parcelas), truncado', () => {
    expect(valorDaParcelaCombinada({ final_total: 100_000, parcelas: 3 }, projeto)).toBe(33_333.33);
  });

  it('sem parcelas no orçamento, o valor da última parcela do projeto', () => {
    expect(valorDaParcelaCombinada({ final_total: 100_000, parcelas: null }, projeto)).toBe(20_000);
    expect(valorDaParcelaCombinada(null, { id: 'p', budget_id: null })).toBe(0);
  });

  it('sugere parcelas mensais depois da última (pela ordem do número, não da lista)', () => {
    expect(parcelasSugeridas(projeto, 2, 20_000)).toEqual([
      { due_date: '2027-01-10', value: 20_000 },
      { due_date: '2027-02-10', value: 20_000 },
    ]);
  });

  it('quantidade negativa vira zero e o máximo é 60', () => {
    expect(parcelasSugeridas(projeto, -1, 1)).toEqual([]);
    expect(parcelasSugeridas(projeto, 500, 1)).toHaveLength(60);
  });

  it('o valor é a soma das parcelas novas', () => {
    const f = form({ prazo: 'mais_prazo', parcelas: [{ due_date: '2027-01-10', value: 20_000 }, { due_date: '2027-02-10', value: 15_000 }] });
    expect(valorDoAditivo(f)).toBe(35_000);
    expect(entradaDoAditivo('proj', f)).toEqual(expect.objectContaining({ valor: 35_000, parcelas: f.parcelas }));
  });
});

describe('aditivo dentro do prazo (cenários 1b e 3)', () => {
  it('aumenta ou reduz o valor; dentro do prazo não manda parcelas', () => {
    expect(valorDoAditivo(form({ valor: 1000.01 }))).toBe(1000.01);
    expect(valorDoAditivo(form({ valor: 1000, sentido: 'reduz' }))).toBe(-1000);
    expect(entradaDoAditivo('proj', form({ valor: 1000, parcelas: [{ due_date: 'x', value: 1 }] })).parcelas).toEqual([]);
  });
});

describe('margem do aditivo (cenário 2)', () => {
  it('com os impostos e as despesas do orçamento e o custo previsto', () => {
    // R$ 10.000 − R$ 5.000 de custo − 26% = R$ 2.400 → 24%.
    expect(margemDoAditivo(10_000, 5_000, despesasDoOrcamento({ taxes_percent: 14, admin_expenses_percent: 12 }))).toBeCloseTo(24, 10);
  });

  it('nula quando reduz (não há margem a conferir)', () => {
    expect(margemDoAditivo(-1000, 0, 26)).toBeNull();
    expect(margemDoAditivo(0, 0, 26)).toBeNull();
  });

  it('despesas do orçamento sem dados = 0', () => {
    expect(despesasDoOrcamento(null)).toBe(0);
  });
});

describe('formulário', () => {
  it('incompleto sem motivo, sem valor ou com parcela sem data ou valor', () => {
    expect(aditivoIncompleto(form({ motivo: ' ', valor: 10 }))).toBe(true);
    expect(aditivoIncompleto(form({ valor: 0 }))).toBe(true);
    expect(aditivoIncompleto(form({ prazo: 'mais_prazo', parcelas: [{ due_date: '', value: 10 }] }))).toBe(true);
    expect(aditivoIncompleto(form({ prazo: 'mais_prazo', parcelas: [{ due_date: '2027-01-10', value: 0 }, { due_date: '2027-02-10', value: 10 }] }))).toBe(true);
    expect(aditivoIncompleto(form({ valor: 10 }))).toBe(false);
  });

  it('horas vazias = nulas; motivo sem espaços', () => {
    expect(entradaDoAditivo('proj', form({ valor: 10, horas: ' ', motivo: ' x ' }))).toEqual({ projectId: 'proj', valor: 10, custo: 0, horas: null, parcelas: [], motivo: 'x' });
    expect(entradaDoAditivo('proj', form({ valor: 10, horas: '40' })).horas).toBe(40);
  });

  it('detalhe da lista', () => {
    expect(detalheDoAditivo({ registrado_em: '2026-11-30T12:00:00', parcelas: [{ due_date: 'a', value: 1 }, { due_date: 'b', value: 1 }], horas: 40 })).toBe('30/11/2026 · 2 parcelas novas · 40 h');
    expect(detalheDoAditivo({ registrado_em: '2026-11-30T12:00:00', parcelas: [], horas: null })).toBe('30/11/2026 · dentro do prazo');
  });

  it('só o GP do projeto, com orçamento aceito e a capacidade, registra', () => {
    expect(podeRegistrarAditivo(true, 'b1', true)).toBe(true);
    expect(podeRegistrarAditivo(true, null, true)).toBe(false);
    expect(podeRegistrarAditivo(false, 'b1', true)).toBe(false);
    expect(podeRegistrarAditivo(true, 'b1', false)).toBe(false);
  });
});
