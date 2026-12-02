import type { ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { calculateEmployeeCost } from '@/lib/employeeCostCalculator';
import { linhasDasVersoes, rotuloDaVigencia, VIGENCIA_DESDE_O_INICIO } from '@/lib/configuracoes/versoesDosEncargos';
import { baseDosEncargos, encargosVigentesEm } from '@/lib/configuracoes/encargosDaVigencia';
import { SituacaoDaVersao } from '@/types/configuracaoTelas';
import { DEFAULT_PAYROLL_PROFILE, type PayrollProfile } from '@/types/payrollProfile';
import type { EmployeeVersionDB } from '@/services/employeeVersionService';
import type { Employee } from '@/hooks/useEmployees';
import { getDefaultWizardData } from '@/components/employees/termination-wizard/types';

/**
 * US-0070: encargos da folha com vigência por data. A versão nova não muda o passado (Folha e custo
 * por hora de 2026 ficam), a mesma data corrige a versão do dia, a rescisão usa a versão da data
 * dela, e a tela mostra as versões com a data de início.
 */

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const TENANT = 't-1';

/** INSS patronal 0% desde o início (Simples) e 20% a partir de 01/01/2027 (cenário 1). */
const perfil = (effectiveFrom: string, inssPatronalRate: number): PayrollProfile => ({
  id: `p-${effectiveFrom}`,
  tenantId: TENANT,
  ...DEFAULT_PAYROLL_PROFILE,
  inssPatronalRate,
  effectiveFrom,
  createdAt: '',
  updatedAt: '',
});
const DESDE_O_INICIO = perfil(VIGENCIA_DESDE_O_INICIO, 0);
const EM_2027 = perfil('2027-01-01', 0.2);
/** Correção retroativa: Simples desde o início e Presumido a partir de 01/10/2026 (vigente hoje). */
const PRESUMIDO = { ...perfil('2026-10-01', 0.2), ratRate: 0.02, terceirosRate: 0.058 };

// ---------- dados e módulos falsos ----------
const dados = vi.hoisted(() => ({
  hoje: null as unknown as PayrollProfile,
  versoes: [] as PayrollProfile[],
  versoesDaPessoa: {} as Record<string, EmployeeVersionDB[]>,
  falhaNaPessoa: null as string | null,
}));
const salvarVersao = vi.fn(async () => undefined);
vi.mock('@/hooks/usePayrollProfile', () => ({
  usePayrollProfile: () => ({ data: dados.hoje, isLoading: false }),
  usePayrollProfileVersions: () => ({ data: dados.versoes, isLoading: false }),
  useSalvarVersaoDeEncargos: () => ({ mutateAsync: salvarVersao, isPending: false }),
}));
vi.mock('@/hooks/useRegimeTributario', () => ({ useRegimeTributario: () => ({ data: null }) }));
vi.mock('@/hooks/useHolidays', () => ({ useHolidays: () => ({ data: [], isLoading: false }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ employee: { id: 'e-admin', tenant_id: TENANT } }) }));
vi.mock('@/services/employeeVersionService', () => ({
  employeeVersionService: {
    getAllVersionsForTenant: vi.fn(async () => []),
    getVersions: vi.fn(async (id: string) => {
      if (id === dados.falhaNaPessoa) throw new Error('falhou');
      return dados.versoesDaPessoa[id] ?? [];
    }),
  },
}));
vi.mock('@/services/employeeService', () => ({
  employeeService: {
    getBenefitsToolsTotals: vi.fn(async () => ({ benefitsTotal: 0, toolsTotal: 0 })),
    refreshEmployeeCostFields: vi.fn(async () => undefined),
  },
}));
const breakdown = vi.hoisted(() => ({ perfis: [] as unknown[] }));
vi.mock('@/lib/terminationCalcs', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/terminationCalcs')>();
  return {
    ...real,
    calculateTerminationBreakdown: (...args: Parameters<typeof real.calculateTerminationBreakdown>) => {
      breakdown.perfis.push(args[2]);
      return real.calculateTerminationBreakdown(...args);
    },
  };
});
vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { PayrollProfileSettingsForm } from '@/components/settings/PayrollProfileSettingsForm';
import TerminationStep3Payroll from '@/components/employees/termination-wizard/TerminationStep3Payroll';
import { usePayrollHistory } from '@/hooks/usePayrollHistory';
import { payrollProfileService } from '@/services/payrollProfileService';
import { recalculoDeEncargosService } from '@/services/recalculoDeEncargosService';
import { employeeService } from '@/services/employeeService';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

/** Só o relógio: o React Query continua com os timers de verdade. */
function hojeE(data: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${data}T12:00:00`));
}

beforeEach(() => {
  dados.hoje = DESDE_O_INICIO;
  dados.versoes = [EM_2027, DESDE_O_INICIO];
  dados.versoesDaPessoa = {};
  dados.falhaNaPessoa = null;
  breakdown.perfis.length = 0;
  salvarVersao.mockClear();
  vi.mocked(employeeService.refreshEmployeeCostFields).mockClear();
  supabaseFalso.limpar();
  hojeE('2026-12-02');
});
afterEach(() => vi.useRealTimers());

describe('lista de versões dos encargos (cenário 5)', () => {
  it('a semente vale desde o início; as outras mostram a data de início', () => {
    expect(rotuloDaVigencia(VIGENCIA_DESDE_O_INICIO)).toBe('Desde o início');
    expect(rotuloDaVigencia('2027-01-01')).toBe('01/01/2027');
  });

  it('da mais recente para a mais antiga: agendada, vigente e anteriores', () => {
    expect(linhasDasVersoes(['2027-01-01', '2026-06-01', VIGENCIA_DESDE_O_INICIO], null, '2026-12-02')).toEqual([
      { effectiveFrom: '2027-01-01', situacao: SituacaoDaVersao.AGENDADA },
      { effectiveFrom: '2026-06-01', situacao: SituacaoDaVersao.VIGENTE },
      { effectiveFrom: VIGENCIA_DESDE_O_INICIO, situacao: SituacaoDaVersao.ANTERIOR },
    ]);
  });

  it('a versão que começa hoje já é a vigente', () => {
    const [linha] = linhasDasVersoes(['2026-12-02', VIGENCIA_DESDE_O_INICIO], null, '2026-12-02');
    expect(linha).toEqual({ effectiveFrom: '2026-12-02', situacao: SituacaoDaVersao.VIGENTE });
  });

  it('a alteração não salva entra como "Ao salvar", na ordem da data', () => {
    const linhas = linhasDasVersoes(['2027-01-01', VIGENCIA_DESDE_O_INICIO], '2026-12-15', '2026-12-02');
    expect(linhas.map((l) => l.situacao)).toEqual([SituacaoDaVersao.AGENDADA, SituacaoDaVersao.AO_SALVAR, SituacaoDaVersao.VIGENTE]);
  });

  it('cenário 2: salvar na mesma data de uma versão não cria outra linha', () => {
    const linhas = linhasDasVersoes(['2027-01-01', VIGENCIA_DESDE_O_INICIO], '2027-01-01', '2026-12-02');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toEqual({ effectiveFrom: '2027-01-01', situacao: SituacaoDaVersao.AO_SALVAR });
  });
});

describe('versão dos encargos vigente numa data', () => {
  it('cenário 2: em 01/01/2027 vale a versão de 2027, não a de hoje', () => {
    expect(encargosVigentesEm([EM_2027, DESDE_O_INICIO], '2027-01-01')).toBe(EM_2027);
    expect(encargosVigentesEm([EM_2027, DESDE_O_INICIO], '2027-06-30')).toBe(EM_2027);
    expect(encargosVigentesEm([EM_2027, DESDE_O_INICIO], '2026-12-31')).toBe(DESDE_O_INICIO);
  });

  it('correção retroativa: setembro de 2026 é do Simples, mesmo com o Presumido vigente hoje', () => {
    expect(encargosVigentesEm([PRESUMIDO, DESDE_O_INICIO], '2026-09-01')).toBe(DESDE_O_INICIO);
    expect(encargosVigentesEm([DESDE_O_INICIO, PRESUMIDO], '2026-10-01')).toBe(PRESUMIDO);
  });

  it('antes da primeira versão, nada; a base do formulário cai nos encargos de hoje', () => {
    expect(encargosVigentesEm([EM_2027], '2026-12-31')).toBeNull();
    expect(baseDosEncargos([], '2027-01-01', DESDE_O_INICIO)).toBe(DESDE_O_INICIO);
    expect(baseDosEncargos([EM_2027, DESDE_O_INICIO], '2027-01-01', DESDE_O_INICIO)).toBe(EM_2027);
    expect(baseDosEncargos([], '2027-01-01', undefined)).toBeNull();
  });
});

describe('payrollProfileService com vigência', () => {
  const linha = (effective_from: string, inss: number) => ({
    id: `p-${effective_from}`, tenant_id: TENANT, effective_from, inss_patronal_rate: String(inss), fgts_rate_clt: '0.08',
    fgts_rate_apprentice: '0.02', rat_rate: '0', terceiros_rate: '0', outros_rate: '0', inss_patronal_prolabore_rate: '0',
    fgts_prolabore_rate: '0', apply_fgts_on_13th: true, apply_inss_on_13th: false, apply_rat_on_13th: false,
    apply_terceiros_on_13th: false, apply_outros_on_13th: false, apply_fgts_on_vacation: true, apply_inss_on_vacation: false,
    apply_rat_on_vacation: false, apply_terceiros_on_vacation: false, apply_outros_on_vacation: false, created_at: '', updated_at: '',
  });

  it('cenário 4: a versão vigente numa data é a de maior início que não passa dela', async () => {
    supabaseFalso.responder('payroll_profiles', { data: linha(VIGENCIA_DESDE_O_INICIO, 0) });
    const p = await payrollProfileService.getVigenteEm(TENANT, '2026-12-15');
    expect(p).toMatchObject({ effectiveFrom: VIGENCIA_DESDE_O_INICIO, inssPatronalRate: 0, fgtsRateClt: 0.08 });
    const [consulta] = supabaseFalso.daTabela('payroll_profiles');
    expect(chamadasDe(consulta, 'eq')).toEqual([['tenant_id', TENANT]]);
    expect(chamadasDe(consulta, 'lte')).toEqual([['effective_from', '2026-12-15']]);
    expect(chamadasDe(consulta, 'order')).toEqual([['effective_from', { ascending: false }]]);
    expect(chamadasDe(consulta, 'limit')).toEqual([[1]]);
  });

  it('o perfil de hoje é a versão vigente hoje, não a agendada', async () => {
    await payrollProfileService.getByTenantId(TENANT);
    const [consulta] = supabaseFalso.daTabela('payroll_profiles');
    expect(chamadasDe(consulta, 'lte')).toEqual([['effective_from', '2026-12-02']]);
  });

  it('sem versão na data, nada', async () => {
    await expect(payrollProfileService.getVigenteEm(TENANT, '1899-12-31')).resolves.toBeNull();
  });

  it('lista as versões da mais recente para a mais antiga', async () => {
    supabaseFalso.responder('payroll_profiles', { data: [linha('2027-01-01', 0.2), linha(VIGENCIA_DESDE_O_INICIO, 0)] });
    const versoes = await payrollProfileService.listVersions(TENANT);
    expect(versoes.map((v) => [v.effectiveFrom, v.inssPatronalRate])).toEqual([['2027-01-01', 0.2], [VIGENCIA_DESDE_O_INICIO, 0]]);
  });

  it('cenário 2: gravar é upsert por conta e data, com quem gravou', async () => {
    supabaseFalso.responder('payroll_profiles', { data: linha('2027-01-01', 0.25) });
    const { tenantId: _t, id: _i, effectiveFrom: _e, createdAt: _c, updatedAt: _u, ...valores } = perfil('2027-01-01', 0.25);
    await payrollProfileService.saveVersion(TENANT, 'e-admin', { effectiveFrom: '2027-01-01', valores });
    const [consulta] = supabaseFalso.daTabela('payroll_profiles');
    const [[gravado, opcoes]] = chamadasDe(consulta, 'upsert') as [[Record<string, unknown>, unknown]];
    expect(gravado).toMatchObject({ tenant_id: TENANT, effective_from: '2027-01-01', created_by: 'e-admin', inss_patronal_rate: 0.25 });
    expect(opcoes).toEqual({ onConflict: 'tenant_id,effective_from' });
  });
});

describe('recálculo do custo das pessoas (cenário 3)', () => {
  const CLT = { id: 'gui', tipo_contratacao: 'CLT', bolsa_auxilio: null, valor_contrato_pj: null, dividendos: null };
  const custoCom = (p: PayrollProfile, salario: number) =>
    calculateEmployeeCost({
      tipoContratacao: 'CLT',
      salarioBruto: salario,
      bolsaAuxilio: 0,
      valorContratoPj: 0,
      proLabore: 0,
      dividendos: 0,
      benefitsTotalMonthly: 0,
      toolsTotalMonthly: 0,
      payrollProfile: p,
    }).totalMonthlyCost;
  const versao = (id: string, de: string, ate: string | null, salario: number, custo: number) =>
    ({ id, employee_id: 'gui', effective_from: de, effective_until: ate, salario_mensal: salario, tipo_contratacao: 'CLT', total_monthly_cost_estimated: custo }) as EmployeeVersionDB;

  beforeEach(() => {
    supabaseFalso.responder('employees', { data: [CLT] });
    supabaseFalso.responder('payroll_profiles', { data: [] });
    vi.spyOn(payrollProfileService, 'listVersions').mockResolvedValue([EM_2027, DESDE_O_INICIO]);
  });

  it('só as versões da vigência em diante, com os encargos de cada uma; o passado fica', async () => {
    dados.versoesDaPessoa.gui = [
      versao('v2025', '2025-01-01', '2026-01-28', 12000, custoCom(DESDE_O_INICIO, 12000)),
      versao('v2026', '2026-01-28', null, 13000, custoCom(DESDE_O_INICIO, 13000)),
    ];
    const resultado = await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01');
    expect(resultado).toEqual({ recalculadas: 1, falhas: 0 });
    const [rpc] = supabaseFalso.rpcs;
    expect(rpc.nome).toBe('aplicar_encargos_nas_versoes');
    const args = rpc.args as { p_employee_id: string; p_vigencia: string; p_custos: Array<{ versao_id: string; total_monthly_cost_estimated: number }> };
    expect(args.p_employee_id).toBe('gui');
    expect(args.p_vigencia).toBe('2027-01-01');
    // A versão que acabou antes da vigência não entra; a aberta é partida na vigência com 20%.
    expect(args.p_custos.map((c) => c.versao_id)).toEqual(['v2026']);
    expect(args.p_custos[0].total_monthly_cost_estimated).toBeCloseTo(custoCom(EM_2027, 13000), 2);
  });

  it('vigência futura não mexe no cadastro de hoje; vigência de hoje ou antes, sim', async () => {
    dados.versoesDaPessoa.gui = [versao('v2026', '2026-01-28', null, 13000, custoCom(DESDE_O_INICIO, 13000))];
    await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01');
    expect(employeeService.refreshEmployeeCostFields).not.toHaveBeenCalled();

    vi.spyOn(payrollProfileService, 'listVersions').mockResolvedValue([perfil('2026-12-01', 0.2), DESDE_O_INICIO]);
    await recalculoDeEncargosService.recalcular(TENANT, '2026-12-01');
    expect(employeeService.refreshEmployeeCostFields).toHaveBeenCalledWith('gui');
  });

  it('versão que começa depois da vigência usa os encargos vigentes no início dela', async () => {
    vi.spyOn(payrollProfileService, 'listVersions').mockResolvedValue([perfil('2027-06-01', 0.25), EM_2027, DESDE_O_INICIO]);
    dados.versoesDaPessoa.gui = [
      versao('v2026', '2026-01-28', '2027-03-01', 13000, custoCom(DESDE_O_INICIO, 13000)),
      versao('v2027', '2027-03-01', null, 14000, custoCom(DESDE_O_INICIO, 14000)),
    ];
    await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01');
    const custos = (supabaseFalso.rpcs[0].args as { p_custos: Array<{ versao_id: string; total_monthly_cost_estimated: number }> }).p_custos;
    expect(custos.find((c) => c.versao_id === 'v2026')?.total_monthly_cost_estimated).toBeCloseTo(custoCom(EM_2027, 13000), 2);
    expect(custos.find((c) => c.versao_id === 'v2027')?.total_monthly_cost_estimated).toBeCloseTo(custoCom(EM_2027, 14000), 2);
  });

  it('custo que não muda não vai ao banco', async () => {
    dados.versoesDaPessoa.gui = [versao('v2026', '2026-01-28', null, 13000, custoCom(EM_2027, 13000))];
    expect(await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01')).toEqual({ recalculadas: 0, falhas: 0 });
    expect(supabaseFalso.rpcs).toHaveLength(0);
  });

  it('pessoa sem versão fica de fora; a falha de uma não para as outras', async () => {
    supabaseFalso.responder('employees', { data: [CLT, { ...CLT, id: 'sem-versao' }, { ...CLT, id: 'quebra' }] });
    dados.falhaNaPessoa = 'quebra';
    dados.versoesDaPessoa.gui = [versao('v2026', '2026-01-28', null, 13000, custoCom(DESDE_O_INICIO, 13000))];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01')).toEqual({ recalculadas: 1, falhas: 1 });
  });

  it('a recusa do banco ao aplicar conta como falha da pessoa', async () => {
    dados.versoesDaPessoa.gui = [versao('v2026', '2026-01-28', null, 13000, custoCom(DESDE_O_INICIO, 13000))];
    supabaseFalso.responder('rpc:aplicar_encargos_nas_versoes', { error: { message: 'permission denied', code: '42501' } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await recalculoDeEncargosService.recalcular(TENANT, '2027-01-01')).toEqual({ recalculadas: 0, falhas: 1 });
  });

  it('erro ao ler as pessoas estoura', async () => {
    supabaseFalso.responder('employees', { error: { message: 'permission denied' } });
    await expect(recalculoDeEncargosService.recalcular(TENANT, '2027-01-01')).rejects.toMatchObject({ message: 'permission denied' });
  });
});

describe('Folha e custo por hora usam a versão de cada mês (cenários 1 e 3)', () => {
  const SALARIO = 10000;
  function comQuery({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
  }
  async function folhaDoAno() {
    supabaseFalso.responder('employees', {
      data: [
        {
          id: 'gui', nome: 'Guilherme', cargo: 'Consultor', status: 'ativo', aloca_em_projetos: true, tipo_contratacao: 'CLT',
          data_admissao: '2025-01-01', salario_mensal: SALARIO, jornada_diaria: 8,
        },
      ],
    });
    for (const t of ['employee_terminations', 'employee_tools', 'employee_benefits']) supabaseFalso.responder(t, { data: [] });
    const { result } = renderHook(() => usePayrollHistory(), { wrapper: comQuery });
    await waitFor(() => expect(result.current.history).toHaveLength(12));
    const inss = (h: typeof result.current.history, mes: string) => h.find((m) => m.key === mes)!.inssPatronalAmount;
    return { competencia: (mes: string) => inss(result.current.history, mes), caixa: (mes: string) => inss(result.current.cashHistory, mes) };
  }

  it('a Folha de 2026 não muda com a versão de 2027', async () => {
    const folha = await folhaDoAno();
    for (const mes of ['2026-01', '2026-06', '2026-12']) {
      expect(folha.competencia(mes)).toBe(0);
      expect(folha.caixa(mes)).toBe(0);
    }
  });

  it('a partir de janeiro de 2027, 20% de INSS patronal', async () => {
    hojeE('2027-03-10');
    const folha = await folhaDoAno();
    expect(folha.competencia('2027-01')).toBeCloseTo(SALARIO * 0.2, 2);
    expect(folha.competencia('2027-03')).toBeCloseTo(SALARIO * 0.2, 2);
  });

  it('versão no meio do mês vale para o mês todo dela (último dia do mês), não para o anterior', async () => {
    dados.versoes = [perfil('2026-06-15', 0.2), DESDE_O_INICIO];
    const folha = await folhaDoAno();
    expect(folha.competencia('2026-05')).toBe(0);
    expect(folha.competencia('2026-06')).toBeCloseTo(SALARIO * 0.2, 2);
  });

  it('sem versões gravadas, a Folha usa os encargos de hoje', async () => {
    dados.versoes = [];
    dados.hoje = perfil('', 0.1);
    const folha = await folhaDoAno();
    expect(folha.competencia('2026-03')).toBeCloseTo(SALARIO * 0.1, 2);
  });
});

describe('rescisão usa a versão da data dela (cenário 4)', () => {
  const PESSOA = {
    id: 'gui', nome: 'Guilherme', tipoContratacao: 'CLT', salarioMensal: 10000, dataAdmissao: '2025-01-01', jornadaDiaria: 8,
  } as unknown as Employee;
  const abrir = (termination_date: string) =>
    render(<TerminationStep3Payroll data={{ ...getDefaultWizardData(), termination_date }} onChange={vi.fn()} employee={PESSOA} />);

  it('rescisão em 15/12/2026 usa a versão vigente em 2026, não a de 2027', () => {
    dados.hoje = EM_2027;
    abrir('2026-12-15');
    expect(breakdown.perfis.at(-1)).toMatchObject({ effectiveFrom: VIGENCIA_DESDE_O_INICIO, inssPatronalRate: 0 });
  });

  it('rescisão em 2027 usa a versão de 2027', () => {
    abrir('2027-02-10');
    expect(breakdown.perfis.at(-1)).toMatchObject({ effectiveFrom: '2027-01-01', inssPatronalRate: 0.2 });
  });

  it('sem data da rescisão, os encargos de hoje', () => {
    abrir('');
    expect(breakdown.perfis.at(-1)).toBe(dados.hoje);
  });
});

describe('tela de Encargos com vigência', () => {
  function abrirEncargos() {
    return render(
      <MemoryRouter>
        <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
        <PayrollProfileSettingsForm />
      </MemoryRouter>,
    );
  }
  const barra = () => within(screen.getByTestId('barra'));
  const versoes = () => within(screen.getByText('Versões').closest('div[class*="rounded"]') as HTMLElement);

  it('cenário 5: mostra a vigente, a agendada e a data de início', () => {
    abrirEncargos();
    expect(versoes().getByText('01/01/2027')).toBeInTheDocument();
    expect(versoes().getByText('Agendada')).toBeInTheDocument();
    expect(versoes().getByText('Desde o início')).toBeInTheDocument();
    expect(versoes().getByText('Vigente')).toBeInTheDocument();
  });

  it('cenário 1: salvar grava a versão com a vigência escolhida, sem mexer na de hoje', async () => {
    abrirEncargos();
    fireEvent.change(screen.getByLabelText('INSS patronal CLT'), { target: { value: '20' } });
    fireEvent.change(barra().getByLabelText('Vale a partir de'), { target: { value: '2027-01-01' } });
    expect(screen.getByLabelText('INSS patronal CLT')).toHaveClass('border-warning-emphasis');
    expect(versoes().getByText('Ao salvar')).toBeInTheDocument();
    await act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar nova versão' })));
    expect(salvarVersao).toHaveBeenCalledWith({
      effectiveFrom: '2027-01-01',
      valores: expect.objectContaining({ inssPatronalRate: 0.2, fgtsRateClt: 0.08 }),
    });
  });

  it('a vigência nasce hoje e, vazia, trava o Salvar', () => {
    abrirEncargos();
    fireEvent.change(screen.getByLabelText('INSS patronal CLT'), { target: { value: '20' } });
    expect(barra().getByLabelText('Vale a partir de')).toHaveValue('2026-12-02');
    fireEvent.change(barra().getByLabelText('Vale a partir de'), { target: { value: '' } });
    expect(barra().getByRole('button', { name: 'Salvar nova versão' })).toBeDisabled();
  });

  const marcado = (rotulo: string) => screen.getByLabelText(rotulo).classList.contains('border-warning-emphasis');
  const vigenciaEm = (data: string) => fireEvent.change(barra().getByLabelText('Vale a partir de'), { target: { value: data } });
  const salvar = () => act(async () => fireEvent.click(barra().getByRole('button', { name: 'Salvar nova versão' })));

  // A data só aparece na barra depois de alterar algum campo: altera-se primeiro, escolhe-se a data depois.
  it('cenário 2: corrigir a versão de 2027 parte dela; o INSS de 20% não vira o 0% de hoje', async () => {
    abrirEncargos();
    expect(screen.getByLabelText('INSS patronal CLT')).toHaveValue('0,0');
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3' } });
    vigenciaEm('2027-01-01');
    expect(screen.getByLabelText('INSS patronal CLT')).toHaveValue('20,0');
    expect(marcado('INSS patronal CLT')).toBe(false);
    expect(screen.getByLabelText('RAT CLT')).toHaveValue('3');
    expect(marcado('RAT CLT')).toBe(true);
    await salvar();
    expect(salvarVersao).toHaveBeenCalledWith({
      effectiveFrom: '2027-01-01',
      valores: expect.objectContaining({ inssPatronalRate: 0.2, ratRate: 0.03, fgtsRateClt: 0.08 }),
    });
    // Salvo, a tela volta aos encargos de hoje.
    expect(screen.getByLabelText('INSS patronal CLT')).toHaveValue('0,0');
  });

  it('correção retroativa: salvar em 01/09/2026 parte do Simples, não do Presumido de hoje', async () => {
    dados.hoje = PRESUMIDO;
    dados.versoes = [PRESUMIDO, DESDE_O_INICIO];
    abrirEncargos();
    expect(screen.getByLabelText('Terceiros CLT')).toHaveValue('5,8');
    fireEvent.change(screen.getByLabelText('Outros CLT'), { target: { value: '1' } });
    vigenciaEm('2026-09-01');
    expect(screen.getByLabelText('Terceiros CLT')).toHaveValue('0,0');
    expect(marcado('Terceiros CLT')).toBe(false);
    await salvar();
    expect(salvarVersao).toHaveBeenCalledWith({
      effectiveFrom: '2026-09-01',
      valores: expect.objectContaining({ inssPatronalRate: 0, ratRate: 0, terceirosRate: 0, outrosRate: 0.01 }),
    });
  });

  it('o campo alterado é marcado contra a versão da data escolhida', () => {
    abrirEncargos();
    fireEvent.change(screen.getByLabelText('INSS patronal CLT'), { target: { value: '20,0' } });
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3' } });
    expect(marcado('INSS patronal CLT')).toBe(true);
    vigenciaEm('2027-01-01');
    expect(marcado('INSS patronal CLT')).toBe(false);
    expect(marcado('RAT CLT')).toBe(true);
  });

  it('Descartar volta aos encargos e à data de hoje', () => {
    abrirEncargos();
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3' } });
    vigenciaEm('2027-01-01');
    fireEvent.click(barra().getByRole('button', { name: 'Descartar' }));
    expect(screen.getByLabelText('INSS patronal CLT')).toHaveValue('0,0');
    fireEvent.change(screen.getByLabelText('RAT CLT'), { target: { value: '3' } });
    expect(barra().getByLabelText('Vale a partir de')).toHaveValue('2026-12-02');
  });
});
