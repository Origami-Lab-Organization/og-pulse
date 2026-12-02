import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Supabase falso: registra cada chamada e responde por tabela/operação ──────────────

interface Call {
  table: string;
  op: 'select' | 'update' | 'insert';
  payload?: Record<string, unknown>;
  filters: Array<[string, ...unknown[]]>;
}

type Reply = { data: unknown; error: unknown };
type Handler = (call: Call) => Reply;

const calls: Call[] = [];
let handler: Handler = () => ({ data: null, error: null });

type Chain = Record<string, (...args: never[]) => unknown>;

function builder(table: string): Chain {
  const call: Call = { table, op: 'select', filters: [] };
  const settle = () => {
    if (!calls.includes(call)) calls.push(call);
    return Promise.resolve(handler(call));
  };
  const filter = (name: string) => (...args: unknown[]) => {
    call.filters.push([name, ...args]);
    return chain;
  };
  const chain: Chain = {
    select: () => chain,
    update: (payload: Record<string, unknown>) => Object.assign(call, { op: 'update', payload }) && chain,
    insert: (payload: Record<string, unknown>) => Object.assign(call, { op: 'insert', payload }) && chain,
    eq: filter('eq'),
    in: filter('in'),
    lte: filter('lte'),
    gt: filter('gt'),
    or: filter('or'),
    order: () => chain,
    limit: () => chain,
    single: settle,
    maybeSingle: settle,
    then: (resolve: (r: Reply) => unknown, reject: (e: unknown) => unknown) => settle().then(resolve, reject),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => builder(table) },
}));

import {
  employeeVersionService,
  EmployeeVersionNotSavedError,
  type CreateVersionInput,
} from '@/services/employeeVersionService';
import { employeeService } from '@/services/employeeService';

// ── Dados ─────────────────────────────────────────────────────────────────────────────

const PGRST204 = {
  code: 'PGRST204',
  message: "Could not find the 'nome' column of 'employee_versions' in the schema cache",
};

const input: CreateVersionInput = {
  employeeId: 'emp-1',
  effectiveFrom: '2026-09-01',
  salarioMensal: 1,
  salarioLiquido: 1,
  beneficios: 0,
  encargos: 0,
  fgts: 0,
  inssEmpresa: 0,
  decimoTerceiro: 0,
  ferias: 0,
  proLabore: 0,
  jornadaMensal: 176,
  jornadaDiaria: 8,
  tipoContratacao: 'PJ',
  cargo: 'Dev',
  totalMonthlyCostEstimated: 2,
  nome: 'Ana',
  valorContratoPj: 3,
  dividendos: 0,
  totalAnnualCostEstimated: 24,
  breakdownJson: { totalMonthlyCost: 2 },
};

const employeeRow = {
  id: 'emp-1',
  nome: 'Ana',
  telefone: '1',
  cpf: '1',
  data_admissao: '2026-01-05',
  data_nascimento: null,
  foto_url: null,
  is_gerente: false,
  system_role: 'user',
  salario_mensal: 1,
  salario_liquido: 1,
  beneficios: 0,
  encargos: 0,
  fgts: 0,
  inss_empresa: 0,
  decimo_terceiro: 0,
  ferias: 0,
  pro_labore: 0,
  jornada_mensal: 176,
  jornada_diaria: 8,
  tipo_contratacao: 'CLT',
  cargo: 'Dev',
  bolsa_auxilio: 0,
  valor_contrato_pj: 0,
  dividendos: 0,
  total_monthly_cost_estimated: 2,
  total_annual_cost_estimated: 24,
  breakdown_json: null,
  pix_key_type: null,
  pix_key: null,
  bank_name: null,
  bank_account_type: null,
  bank_agency: null,
  bank_account: null,
};

const openVersion = { id: 'v-open', effective_until: null };

/** Linha do tempo com uma versão aberta; o INSERT responde `insertReply`. */
function timelineWithOpenVersion(insertReply: Reply): Handler {
  return (call) => {
    if (call.table === 'employees') {
      return { data: call.op === 'update' ? { ...employeeRow, ...call.payload } : employeeRow, error: null };
    }
    if (call.table !== 'employee_versions') return { data: [], error: null };
    if (call.op === 'insert') return insertReply;
    if (call.op === 'update') return { data: null, error: null };
    const isContaining = call.filters.some(([f]) => f === 'or');
    const isAnyVersion = call.filters.length === 1;
    if (isAnyVersion) return { data: { id: 'v-open' }, error: null };
    if (isContaining) return { data: [openVersion], error: null };
    return { data: null, error: null };
  };
}

const versionUpdates = () => calls.filter((c) => c.table === 'employee_versions' && c.op === 'update');
const versionInserts = () => calls.filter((c) => c.table === 'employee_versions' && c.op === 'insert');
/** O UPDATE que congela os totais na versão substituída (os de fechar/reabrir só mexem em effective_until). */
const isFreeze = (c: Call) => c.table === 'employee_versions' && c.op === 'update' && !!c.payload && 'total_benefits_cost' in c.payload;
const freezes = () => calls.filter(isFreeze);

beforeEach(() => {
  calls.length = 0;
  handler = () => ({ data: null, error: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

// ── createVersion ─────────────────────────────────────────────────────────────────────

describe('employeeVersionService.createVersion', () => {
  it('fecha a versão vigente e grava a nova com todas as colunas do cadastro', async () => {
    handler = timelineWithOpenVersion({ data: { id: 'v-new' }, error: null });

    const created = await employeeVersionService.createVersion(input);

    expect(created).toEqual({ id: 'v-new' });
    const [close] = versionUpdates();
    expect(close.payload).toEqual({ effective_until: '2026-09-01' });
    expect(close.filters).toContainEqual(['in', 'id', ['v-open']]);
    const [insert] = versionInserts();
    expect(insert.payload).toMatchObject({
      employee_id: 'emp-1',
      effective_from: '2026-09-01',
      effective_until: null,
      nome: 'Ana',
      valor_contrato_pj: 3,
      total_annual_cost_estimated: 24,
      breakdown_json: { totalMonthlyCost: 2 },
    });
  });

  it('reabre a versão fechada e lança o erro quando o INSERT falha', async () => {
    handler = timelineWithOpenVersion({ data: null, error: PGRST204 });

    await expect(employeeVersionService.createVersion(input)).rejects.toBe(PGRST204);

    const [close, reopen] = versionUpdates();
    expect(close.payload).toEqual({ effective_until: '2026-09-01' });
    expect(reopen.payload).toEqual({ effective_until: null });
    expect(reopen.filters).toContainEqual(['eq', 'id', 'v-open']);
  });

  it('quando a reabertura também falha, lança o erro que diz que a pessoa ficou sem marco vigente', async () => {
    const base = timelineWithOpenVersion({ data: null, error: PGRST204 });
    handler = (call) =>
      call.op === 'update' && call.filters.some(([f]) => f === 'eq')
        ? { data: null, error: { code: 'PGRST301', message: 'JWT expired' } }
        : base(call);

    await expect(employeeVersionService.createVersion(input)).rejects.toThrow(
      /A versão anterior não pôde ser reaberta \(JWT expired\)\. A pessoa ficou sem marco vigente/,
    );
  });

  it('não faz UPDATE quando não há versão a fechar', async () => {
    handler = (call) =>
      call.op === 'insert'
        ? { data: { id: 'v-first' }, error: null }
        : { data: call.op === 'select' && call.filters.some(([f]) => f === 'or') ? [] : null, error: null };

    await employeeVersionService.createVersion(input);

    expect(versionUpdates()).toHaveLength(0);
    expect(versionInserts()).toHaveLength(1);
  });

  it('encaixa antes de uma versão já agendada', async () => {
    handler = (call) => {
      if (call.op === 'insert') return { data: { id: 'v-new' }, error: null };
      if (call.filters.some(([f]) => f === 'gt')) return { data: { effective_from: '2026-10-01' }, error: null };
      return { data: [], error: null };
    };

    await employeeVersionService.createVersion(input);

    expect(versionInserts()[0].payload).toMatchObject({ effective_until: '2026-10-01' });
  });
});

describe('EmployeeVersionNotSavedError', () => {
  it('leva a mensagem do erro do PostgREST', () => {
    const error = new EmployeeVersionNotSavedError(PGRST204);
    expect(error.message).toBe(PGRST204.message);
    expect(error.original).toBe(PGRST204);
    expect(error).toBeInstanceOf(Error);
  });

  it('aceita Error e valores sem mensagem', () => {
    expect(new EmployeeVersionNotSavedError(new Error('x')).message).toBe('x');
    expect(new EmployeeVersionNotSavedError('falhou').message).toBe('falhou');
  });
});

// ── employeeService: a falha da versão chega a quem chamou ─────────────────────────────

describe('employeeService.update com novo marco financeiro', () => {
  it('lança EmployeeVersionNotSavedError quando a versão não é gravada', async () => {
    handler = timelineWithOpenVersion({ data: null, error: PGRST204 });

    const promise = employeeService.update('emp-1', { salarioMensal: 5 }, true, '2026-01-01');

    await expect(promise).rejects.toBeInstanceOf(EmployeeVersionNotSavedError);
    await expect(promise).rejects.toMatchObject({ message: PGRST204.message });
    expect(calls.some((c) => c.table === 'employees' && c.op === 'update')).toBe(true);
  });

  it('não congela a versão substituída quando a nova não grava', async () => {
    handler = timelineWithOpenVersion({ data: null, error: PGRST204 });

    await expect(
      employeeService.update('emp-1', { salarioMensal: 5 }, true, '2026-01-01'),
    ).rejects.toBeInstanceOf(EmployeeVersionNotSavedError);
    expect(freezes()).toHaveLength(0);
  });

  it('congela a versão substituída só depois que a nova grava', async () => {
    handler = timelineWithOpenVersion({ data: { id: 'v-new' }, error: null });

    await employeeService.update('emp-1', { salarioMensal: 5 }, true, '2026-01-01');

    const [freeze] = freezes();
    expect(freeze).toBeDefined();
    expect(calls.indexOf(freeze)).toBeGreaterThan(calls.indexOf(versionInserts()[0]));
  });

  it('marco gravado e congelamento falho: o erro diz que o marco foi salvo', async () => {
    const base = timelineWithOpenVersion({ data: { id: 'v-new' }, error: null });
    handler = (call) => (isFreeze(call) ? { data: null, error: PGRST204 } : base(call));

    const promise = employeeService.update('emp-1', { salarioMensal: 5 }, true, '2026-01-01');

    await expect(promise).rejects.not.toBeInstanceOf(EmployeeVersionNotSavedError);
    await expect(promise).rejects.toThrow(/O marco financeiro foi salvo, mas o período anterior/);
    expect(versionInserts()).toHaveLength(1);
  });

  it('devolve a ficha quando a versão é gravada', async () => {
    handler = timelineWithOpenVersion({ data: { id: 'v-new' }, error: null });

    const updated = await employeeService.update('emp-1', { salarioMensal: 5 }, true, '2026-01-01');

    expect(updated.salario_mensal).toBe(5);
    expect(versionInserts()).toHaveLength(1);
  });
});

describe('employeeService.snapshotVersionForBenefitsToolsChange', () => {
  it('lança EmployeeVersionNotSavedError em vez de seguir sem marco', async () => {
    handler = timelineWithOpenVersion({ data: null, error: PGRST204 });

    await expect(
      employeeService.snapshotVersionForBenefitsToolsChange('emp-1', '2026-09-01'),
    ).rejects.toBeInstanceOf(EmployeeVersionNotSavedError);
  });

  it('grava a versão quando o banco aceita e congela a anterior depois', async () => {
    handler = timelineWithOpenVersion({ data: { id: 'v-new' }, error: null });

    await employeeService.snapshotVersionForBenefitsToolsChange('emp-1', '2026-09-01');

    expect(versionInserts()).toHaveLength(1);
    expect(calls.indexOf(freezes()[0])).toBeGreaterThan(calls.indexOf(versionInserts()[0]));
  });

  it('não congela a anterior quando a nova não grava', async () => {
    handler = timelineWithOpenVersion({ data: null, error: PGRST204 });

    await expect(
      employeeService.snapshotVersionForBenefitsToolsChange('emp-1', '2026-09-01'),
    ).rejects.toBeInstanceOf(EmployeeVersionNotSavedError);
    expect(freezes()).toHaveLength(0);
  });
});
