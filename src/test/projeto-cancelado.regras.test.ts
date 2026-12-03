import { describe, expect, it } from 'vitest';
import {
  alocacaoAteOCorte,
  comissoesAteOCorte,
  corteDoProjeto,
  cortesDosProjetos,
  custosLancadosAteOCorte,
  aindaNaoComecou,
  erroDaDataDoCancelamento,
  custosPrevistosAteOCorte,
  fornecedoresAteOCorte,
  fracaoDoPlanejado,
  lancamentoConta,
  materiaisAteOCorte,
  mesDoProjeto,
  mesLancadoConta,
  momentoDoCancelamento,
  parcelaConta,
  soLancadoAteOCorte,
  soParcelasQueContam,
} from '@/lib/projetoCancelado';

/**
 * US-0088: projeto cancelado conta nos números até o cancelamento. Cancelado em 17/12/2026, com
 * início em 01/10/2026; o projeto "ativo" é o controle, que nada muda.
 */

const CANCELADO = 'cancelado';
const ATIVO = 'ativo';
const corteDe = cortesDosProjetos([
  { id: CANCELADO, status: 'cancelled', cancelled_at: '2026-12-17T12:00:00+00:00' },
  { id: ATIVO, status: 'active', cancelled_at: null },
]);
const CORTE = { data: '2026-12-17' };
const inicioDe = (id: string) => (id === CANCELADO || id === ATIVO ? '2026-10-01' : null);

describe('corte do cancelamento', () => {
  it('só projeto cancelado tem corte, no dia de cancelled_at', () => {
    expect(corteDoProjeto({ status: 'cancelled', cancelled_at: '2026-12-17T12:00:00+00:00' })).toEqual(CORTE);
    expect(corteDoProjeto({ status: 'active', cancelled_at: '2026-12-17T12:00:00+00:00' })).toBeNull();
    expect(corteDoProjeto({ status: 'cancelled', cancelled_at: null })).toEqual({ data: null });
    expect(corteDeDesconhecido()).toBeNull();
  });

  it('o dia é o de São Paulo, como no banco e no MCP, qualquer que seja o fuso do navegador', () => {
    // 01:30 UTC do dia 18 ainda é 22:30 do dia 17 em São Paulo.
    expect(corteDoProjeto({ status: 'cancelled', cancelled_at: '2026-12-18T01:30:00+00:00' })).toEqual({ data: '2026-12-17' });
    expect(corteDoProjeto({ status: 'cancelled', cancelled_at: '2026-12-17T03:30:00+00:00' })).toEqual({ data: '2026-12-17' });
  });

  function corteDeDesconhecido() {
    return corteDe('fora-da-lista');
  }
});

describe('cenário 1: o realizado até o cancelamento conta', () => {
  it('lançamento até o dia do cancelamento conta; depois, não', () => {
    expect(lancamentoConta(CORTE, '2026-12-17')).toBe(true);
    expect(lancamentoConta(CORTE, '2026-12-01')).toBe(true);
    expect(lancamentoConta(CORTE, '2026-12-18')).toBe(false);
    expect(lancamentoConta(null, '2030-01-01')).toBe(true);
  });

  it('cancelado sem data registrada mantém todo o realizado', () => {
    expect(lancamentoConta({ data: null }, '2030-01-01')).toBe(true);
  });

  it('realizado guardado só por mês conta até o mês do cancelamento', () => {
    expect(mesLancadoConta(CORTE, { ano: 2026, mes: 11 })).toBe(true);
    expect(mesLancadoConta(CORTE, { ano: 2027, mes: 0 })).toBe(false);
  });

  it('horas: só as lançadas até o corte do projeto delas', () => {
    const horas = [
      { project_id: CANCELADO, work_date: '2026-12-10', hours: 8 },
      { project_id: CANCELADO, work_date: '2026-12-20', hours: 8 },
      { project_id: ATIVO, work_date: '2026-12-20', hours: 8 },
    ];
    const ficam = soLancadoAteOCorte(horas, corteDe, (h) => h.work_date);
    expect(ficam.map((h) => `${h.project_id} ${h.work_date}`)).toEqual(['cancelado 2026-12-10', 'ativo 2026-12-20']);
  });

  it('comissão paga conta até a data do pagamento', () => {
    const comissoes = [
      { project_id: CANCELADO, planned_value: 100, is_paid: true, paid_date: '2026-11-05' },
      { project_id: CANCELADO, planned_value: 100, is_paid: true, paid_date: '2026-12-20' },
      { project_id: CANCELADO, planned_value: 100, paid_date: '2026-12-01' },
    ];
    expect(comissoesAteOCorte(comissoes, corteDe).map((c) => c.paid_date)).toEqual(['2026-11-05', '2026-12-01']);
  });
});

describe('cenário 2: o que não aconteceu não conta', () => {
  it('parcela de cancelado só conta emitida (NF ou recebida); a de projeto em andamento, sempre', () => {
    expect(parcelaConta(CORTE, { status: 'received' })).toBe(true);
    // NF emitida e não recebida segue: o cliente deve (Victor Couto, 03/12/2026).
    expect(parcelaConta(CORTE, { status: 'invoiced' })).toBe(true);
    expect(parcelaConta(CORTE, { status: 'sent' })).toBe(true);
    expect(parcelaConta(CORTE, { status: 'pending' })).toBe(false);
    expect(parcelaConta(CORTE, { status: 'overdue', invoice_date: null })).toBe(false);
    // A data da NF é a prevista: parcela não emitida com data de NF não conta (em produção, 26
    // parcelas pendentes têm a data preenchida, 03/12/2026).
    expect(parcelaConta(CORTE, { status: 'pending', invoice_date: '2026-11-15' })).toBe(false);
    expect(parcelaConta(CORTE, { status: 'overdue', invoice_date: '2026-11-15' })).toBe(false);
    expect(parcelaConta(null, { status: 'pending' })).toBe(true);
  });

  it('a lista de parcelas perde só as não emitidas do cancelado', () => {
    const parcelas = [
      { project_id: CANCELADO, status: 'received', value: 10 },
      { project_id: CANCELADO, status: 'pending', value: 20 },
      { project_id: CANCELADO, status: 'invoiced', invoice_date: '2026-11-15', value: 25 },
      { project_id: ATIVO, status: 'pending', value: 30 },
    ];
    expect(soParcelasQueContam(parcelas, corteDe).map((p) => p.value)).toEqual([10, 25, 30]);
  });

  it('fornecedor: realizado até o mês do corte; previsto na fração do mês', () => {
    const [cancelado, ativo] = fornecedoresAteOCorte(
      [
        {
          project_id: CANCELADO,
          actuals: [{ month_number: 3, value: 50 }, { month_number: 4, value: 50 }],
          plannedMonths: [{ month_number: 3, value: 31 }, { month_number: 4, value: 31 }],
          plannedMonthsFull: [{ month_number: 2, value: 10 }, { month_number: 3, value: 31 }],
        },
        { project_id: ATIVO, actuals: [{ month_number: 4, value: 50 }] },
      ],
      corteDe,
      inicioDe,
    );
    // Mês 3 do projeto = dezembro (início em outubro); mês 4 = janeiro.
    expect(cancelado.actuals).toEqual([{ month_number: 3, value: 50 }]);
    expect(cancelado.plannedMonths?.map((m) => m.value)).toEqual([17, 0]);
    expect(cancelado.plannedMonthsFull?.map((m) => m.value)).toEqual([10, 17]);
    expect(ativo.actuals).toEqual([{ month_number: 4, value: 50 }]);
  });

  it('material: realizado depois do mês do corte sai; previsto fica na fração', () => {
    const materiais = materiaisAteOCorte(
      [
        { project_id: CANCELADO, month_number: 3, value: 100, is_realized: true },
        { project_id: CANCELADO, month_number: 4, value: 100, is_realized: true },
        { project_id: CANCELADO, month_number: 3, value: 31, is_realized: false },
        { project_id: CANCELADO, month_number: 5, value: 31, is_realized: false },
      ],
      corteDe,
      inicioDe,
    );
    expect(materiais.map((m) => `${m.month_number} ${m.is_realized} ${m.value}`)).toEqual([
      '3 true 100',
      '3 false 17',
      '5 false 0',
    ]);
  });

  it('comissão prevista na fração do mês do vencimento da parcela', () => {
    const [dezembro, janeiro] = comissoesAteOCorte(
      [
        { project_id: CANCELADO, planned_value: 31, is_paid: false, installment: { due_date: '2026-12-28' } },
        { project_id: CANCELADO, planned_value: 31, is_paid: false, installment: [{ due_date: '2027-01-10' }] },
      ],
      corteDe,
    );
    expect(dezembro.planned_value).toBe(17);
    expect(janeiro.planned_value).toBe(0);
  });

  it('custos por categoria no mês do ano: realizado até o mês do corte, previsto na fração', () => {
    const custos = [
      { project_id: CANCELADO, monthIndex: 10, value: 31 },
      { project_id: CANCELADO, monthIndex: 11, value: 31 },
      { project_id: ATIVO, monthIndex: 11, value: 31 },
    ];
    expect(custosLancadosAteOCorte(custos, corteDe, 2027)).toEqual([custos[2]]);
    expect(custosLancadosAteOCorte(custos, corteDe, 2026)).toEqual(custos);
    expect(custosPrevistosAteOCorte(custos, corteDe, 2026).map((c) => c.value)).toEqual([31, 17, 31]);
  });
});

describe('cenário 3: alocação até o cancelamento', () => {
  it('80 h/mês cancelado em 17/12: dezembro conta 80 × 17/31; janeiro, nada; novembro, cheio', () => {
    expect(fracaoDoPlanejado(CORTE, { ano: 2026, mes: 10 })).toBe(1);
    expect(fracaoDoPlanejado(CORTE, { ano: 2026, mes: 11 })).toBeCloseTo(17 / 31);
    expect(fracaoDoPlanejado(CORTE, { ano: 2027, mes: 0 })).toBe(0);
    expect(fracaoDoPlanejado(null, { ano: 2027, mes: 0 })).toBe(1);

    const [novembro, dezembro, janeiro, outro] = alocacaoAteOCorte(
      [
        { project_id: CANCELADO, year: 2026, month: 11, planned_hours: 80 },
        { project_id: CANCELADO, year: 2026, month: 12, planned_hours: 80 },
        { project_id: CANCELADO, year: 2027, month: 1, planned_hours: 80 },
        { project_id: ATIVO, year: 2027, month: 1, planned_hours: 80 },
      ],
      corteDe,
    );
    expect(novembro.planned_hours).toBe(80);
    expect(dezembro.planned_hours).toBeCloseTo(43.87, 2);
    expect(janeiro.planned_hours).toBe(0);
    expect(outro.planned_hours).toBe(80);
  });

  it('fevereiro conta pelos dias dele (28), e o último dia do mês conta inteiro', () => {
    expect(fracaoDoPlanejado({ data: '2027-02-14' }, { ano: 2027, mes: 1 })).toBe(0.5);
    expect(fracaoDoPlanejado({ data: '2026-12-31' }, { ano: 2026, mes: 11 })).toBe(1);
  });

  it('cancelado sem data registrada não tem mais planejado', () => {
    expect(fracaoDoPlanejado({ data: null }, { ano: 2020, mes: 0 })).toBe(0);
  });

  it('mês do projeto vira mês do calendário a partir do início', () => {
    expect(mesDoProjeto('2026-10-15', 1)).toEqual({ ano: 2026, mes: 9 });
    expect(mesDoProjeto('2026-10-15', 4)).toEqual({ ano: 2027, mes: 0 });
  });
});

describe('cenário 5: a data do cancelamento', () => {
  it('fica entre o início do projeto e hoje', () => {
    expect(erroDaDataDoCancelamento('2026-12-03', '2026-10-01', '2026-12-03')).toBeNull();
    expect(erroDaDataDoCancelamento('2026-10-01', '2026-10-01', '2026-12-03')).toBeNull();
    expect(erroDaDataDoCancelamento('2026-12-04', '2026-10-01', '2026-12-03')).toBe('A data do cancelamento não pode ser futura.');
    expect(erroDaDataDoCancelamento('2026-09-30', '2026-10-01', '2026-12-03')).toBe(
      'A data do cancelamento não pode ser anterior ao início do projeto.',
    );
    expect(erroDaDataDoCancelamento('', '2026-10-01', '2026-12-03')).toBe('Escolha a data do cancelamento.');
  });

  it('projeto com início depois de hoje ainda não começou e não é cancelado', () => {
    expect(aindaNaoComecou('2026-12-04', '2026-12-03')).toBe(true);
    expect(aindaNaoComecou('2026-12-03', '2026-12-03')).toBe(false);
    expect(aindaNaoComecou(null, '2026-12-03')).toBe(false);
  });

  it('grava meio-dia UTC, que é o mesmo dia em São Paulo e volta como o dia escolhido', () => {
    expect(momentoDoCancelamento('2026-12-17')).toBe('2026-12-17T12:00:00.000Z');
    expect(corteDoProjeto({ status: 'cancelled', cancelled_at: momentoDoCancelamento('2026-12-17') })).toEqual(CORTE);
  });
});
