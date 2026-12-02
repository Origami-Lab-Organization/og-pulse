import { describe, expect, it } from 'vitest';
import { anosComFeriado, feriadosDoAno } from '@/lib/configuracoes/feriadosDoAno';
import { brasiliaParaUtc, utcParaBrasilia } from '@/lib/configuracoes/horarioDeBrasilia';
import { formatarValorHora, lerValorHora, montarGradeDePrecos } from '@/lib/configuracoes/gradeDePrecos';
import { alternar, entradasPorPerfil, marcado, perfisCom } from '@/lib/configuracoes/matrizDePerfis';
import type { Holiday } from '@/types/holiday';
import { RoleRateStatus, type RoleRateDB } from '@/types/roleRate';

/** US-0069: regras das telas de Configurações redesenhadas. */

const feriado = (p: Partial<Holiday>): Holiday =>
  ({ id: p.name ?? 'x', tenant_id: 't', name: 'x', holiday_type: 'fixed', fixed_day: null, fixed_month: null, specific_date: null, reference_year: null, is_active: true, created_at: '', updated_at: '', ...p }) as Holiday;

describe('feriados do ano', () => {
  const lista = [
    feriado({ name: 'Natal', fixed_day: 25, fixed_month: 12 }),
    feriado({ name: 'Confraternização', fixed_day: 1, fixed_month: 1 }),
    feriado({ name: 'Carnaval', holiday_type: 'floating', specific_date: '2026-02-17', reference_year: 2026 }),
    feriado({ name: 'Carnaval 27', holiday_type: 'floating', specific_date: '2027-02-09', reference_year: 2027 }),
  ];

  it('fixo aparece em todo ano; móvel só no ano da data; ordenado pela data', () => {
    expect(feriadosDoAno(lista, 2026).map((f) => f.feriado.name)).toEqual(['Confraternização', 'Carnaval', 'Natal']);
    expect(feriadosDoAno(lista, 2027).map((f) => f.feriado.name)).toEqual(['Confraternização', 'Carnaval 27', 'Natal']);
  });

  it('a data do fixo é a do ano pedido', () => {
    const natal = feriadosDoAno(lista, 2027).find((f) => f.feriado.name === 'Natal')!;
    expect(natal.data.getFullYear()).toBe(2027);
    expect(natal.data.getMonth()).toBe(11);
  });

  it('fixo sem dia ou mês não entra', () => {
    expect(feriadosDoAno([feriado({ name: 'quebrado', fixed_day: 1 })], 2026)).toEqual([]);
  });

  it('o seletor de ano vai do primeiro ao último ano com feriado datado; o fixo não marca ano (US-0081)', () => {
    expect(anosComFeriado(lista)).toEqual({ primeiro: 2026, ultimo: 2027 });
    expect(anosComFeriado([feriado({ name: 'Pontual', holiday_type: 'one_time', specific_date: '2024-11-20' }), ...lista])).toEqual({ primeiro: 2024, ultimo: 2027 });
    expect(anosComFeriado([feriado({ name: 'Só ano', holiday_type: 'floating', reference_year: 2025 })])).toEqual({ primeiro: 2025, ultimo: 2025 });
    expect(anosComFeriado([feriado({ name: 'Natal', fixed_day: 25, fixed_month: 12, reference_year: 2020 })])).toEqual({ primeiro: null, ultimo: null });
    expect(anosComFeriado([])).toEqual({ primeiro: null, ultimo: null });
  });
});

describe('horário de Brasília', () => {
  it.each([
    ['19:00', '16:00'],
    ['12:00', '09:00'],
    ['02:30', '23:30'],
  ])('UTC %s = Brasília %s, e volta', (utc, bra) => {
    expect(utcParaBrasilia(utc)).toBe(bra);
    expect(brasiliaParaUtc(bra)).toBe(utc);
  });
});

const rate = (p: Partial<RoleRateDB>): RoleRateDB =>
  ({ id: `${p.role_name}-${p.seniority}`, tenant_id: 't', role_name: 'Consultor', seniority: 'pleno', hourly_rate: 100, description: null, is_active: true, status: RoleRateStatus.ACTIVE, created_at: '', updated_at: '', ...p }) as RoleRateDB;

describe('grade de preços', () => {
  const rates = [
    rate({ role_name: 'Consultor', seniority: 'junior', hourly_rate: 120 }),
    rate({ role_name: 'Consultor', seniority: 'senior', hourly_rate: 220 }),
    rate({ role_name: 'Analista', seniority: 'pleno', hourly_rate: 150 }),
    rate({ role_name: 'Designer', seniority: 'pleno', status: RoleRateStatus.ARCHIVED }),
  ];

  it('junta as senioridades de cada papel numa linha, em ordem alfabética', () => {
    const grade = montarGradeDePrecos(rates, RoleRateStatus.ACTIVE);
    expect(grade.map((l) => l.papel)).toEqual(['Analista', 'Consultor']);
    expect(grade[1].celulas.junior?.hourly_rate).toBe(120);
    expect(grade[1].celulas.pleno).toBeUndefined();
  });

  it('mostra só o estado escolhido e filtra pela busca', () => {
    expect(montarGradeDePrecos(rates, RoleRateStatus.ARCHIVED).map((l) => l.papel)).toEqual(['Designer']);
    expect(montarGradeDePrecos(rates, RoleRateStatus.ACTIVE, 'cons').map((l) => l.papel)).toEqual(['Consultor']);
  });

  it.each([
    ['180,50', 180.5],
    ['1.180,50', 1180.5],
    ['180.50', 180.5],
    ['1.180', 1180],
    ['', null],
    ['abc', null],
    ['-5', null],
  ])('lê "%s" como %s', (texto, valor) => {
    expect(lerValorHora(texto)).toBe(valor);
  });

  it('formata em reais com duas casas', () => {
    expect(formatarValorHora(1180.5)).toBe('1.180,50');
  });
});

describe('matriz de perfis', () => {
  const gravado = new Map([
    ['admin', new Set(['config', 'perfis'])],
    ['gp', new Set(['portfolio'])],
  ]);

  it('alternar marca e desmarca; voltar ao gravado tira a alteração', () => {
    let alt = alternar(gravado, {}, 'gp', 'config');
    expect(alt).toEqual({ gp: { config: true } });
    expect(marcado(gravado, alt, 'gp', 'config')).toBe(true);
    alt = alternar(gravado, alt, 'gp', 'config');
    expect(alt).toEqual({});
  });

  it('grava por perfil só o que mudou', () => {
    let alt = alternar(gravado, {}, 'gp', 'config');
    alt = alternar(gravado, alt, 'admin', 'perfis');
    expect(entradasPorPerfil(alt)).toEqual([
      { roleId: 'gp', entries: [{ capability: 'config', enabled: true }] },
      { roleId: 'admin', entries: [{ capability: 'perfis', enabled: false }] },
    ]);
  });

  it('conta quantos perfis ficam com a capacidade, já com as alterações', () => {
    expect(perfisCom(gravado, {}, ['admin', 'gp'], 'perfis')).toBe(1);
    expect(perfisCom(gravado, alternar(gravado, {}, 'gp', 'perfis'), ['admin', 'gp'], 'perfis')).toBe(2);
  });
});
