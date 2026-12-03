import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));
vi.mock('@/services/employeeDirectoryService', () => ({
  fetchEmployeeDirectoryMap: async () => new Map(),
  withDirectoryIdentity: <T,>(rows: T[]) => rows,
}));
vi.mock('@/services/projectCostsService', () => ({
  fetchProjectSuppliersRaw: vi.fn(async () => []),
  fetchProjectMaterialsRaw: vi.fn(async () => []),
}));

import { projectService } from '@/services/projectService';
import { buscarDadosDoMembro, buscarMinhasHoras } from '@/services/visaoDoMembroService';
import { fetchProjectMaterialsRaw, fetchProjectSuppliersRaw } from '@/services/projectCostsService';
import { ProjecaoDoProjeto } from '@/types/visaoDoMembro';

/** US-0086 — o que a tela do membro pede ao banco: nada de custo, nada de horas dos colegas. */

const selectDe = (tabela: string) => supabaseFalso.daTabela(tabela).map((c) => String(chamadasDe(c, 'select')[0]?.[0] ?? ''));

describe('getById na projeção do membro (cenário 4)', () => {
  beforeEach(() => {
    supabaseFalso.limpar();
    vi.mocked(fetchProjectSuppliersRaw).mockClear();
    vi.mocked(fetchProjectMaterialsRaw).mockClear();
    supabaseFalso.responder('projects', { data: { id: 'p1', tenant_id: 't1', name: 'Compete', service_line: null } });
    supabaseFalso.responder('project_members', { data: [{ id: 'pm1', employee_id: 'e1', role: 'Consultora' }] });
  });

  it('não pede custo/hora, salário, valor do contrato nem colunas com *', async () => {
    const projeto = await projectService.getById('p1', 't1', ProjecaoDoProjeto.DO_MEMBRO);

    expect(projeto?.name).toBe('Compete');
    const pedidos = [...selectDe('projects'), ...selectDe('project_members')].join('\n');
    expect(pedidos).not.toMatch(/\*/);
    expect(pedidos).not.toMatch(/hourly_rate|total_monthly_cost_estimated|cost_per_hour|salario|financials|total_value/);
    expect(supabaseFalso.daTabela('project_installments')).toHaveLength(0);
    expect(fetchProjectSuppliersRaw).not.toHaveBeenCalled();
    expect(fetchProjectMaterialsRaw).not.toHaveBeenCalled();
    expect(projeto?.installments).toEqual([]);
  });

  it('a projeção completa continua a mesma para o GP e o financeiro', async () => {
    supabaseFalso.responder('project_installments', { data: [] });
    await projectService.getById('p1', 't1');
    expect(selectDe('project_installments')).toHaveLength(1);
    expect(fetchProjectSuppliersRaw).toHaveBeenCalled();
  });
});

describe('horas da própria pessoa (cenário 3)', () => {
  beforeEach(() => supabaseFalso.limpar());

  it('pede minhas_horas_nos_projetos com o mês, e não as RPCs da equipe', async () => {
    supabaseFalso.responder('rpc:minhas_horas_nos_projetos', {
      data: [{ project_id: 'p1', planejado_total: 120, lancado_total: 90, planejado_no_mes: 40, lancado_no_mes: 26 }],
    });

    const horas = await buscarMinhasHoras(['p1'], new Date(2026, 10, 15));

    expect(horas.get('p1')?.lancadoNoMes).toBe(26);
    expect(supabaseFalso.rpcs).toEqual([
      { nome: 'minhas_horas_nos_projetos', args: { p_project_ids: ['p1'], p_ano: 2026, p_mes: 11 } },
    ]);
  });

  it('sem projeto, nem chama o banco', async () => {
    await buscarMinhasHoras([], new Date());
    expect(supabaseFalso.rpcs).toHaveLength(0);
  });

  it('a tela do membro lê a equipe pela RPC sem horas e as próprias horas do mês', async () => {
    supabaseFalso.responder('rpc:equipe_do_projeto', {
      data: [
        { employee_id: 'gp', nome: 'Victor Couto', cargo: 'Diretor', foto_url: null, papel: null, gerente: true },
        { employee_id: 'e1', nome: 'Ana Souza', cargo: 'Consultora', foto_url: null, papel: 'Consultora', gerente: false },
      ],
    });
    supabaseFalso.responder('rpc:minhas_horas_nos_projetos', {
      data: [{ project_id: 'p1', planejado_total: 120, lancado_total: 90, planejado_no_mes: 40, lancado_no_mes: 26 }],
    });
    supabaseFalso.responder('project_milestones', { data: [] });
    supabaseFalso.responder('project_okrs', { data: [] });
    supabaseFalso.responder('project_stakeholders', { data: [] });

    const dados = await buscarDadosDoMembro('p1', new Date(2026, 10, 15));

    expect(dados.equipe.map((p) => p.nome)).toEqual(['Victor Couto', 'Ana Souza']);
    expect(dados.minhasHoras).toEqual({ planejadoTotal: 120, lancadoTotal: 90, planejadoNoMes: 40, lancadoNoMes: 26 });
    const nomes = supabaseFalso.rpcs.map((r) => r.nome);
    expect(nomes).not.toContain('get_member_planned_hours');
    expect(nomes).not.toContain('get_member_actual_hours');
    expect(nomes).not.toContain('get_project_actual_hours');
    expect(supabaseFalso.daTabela('project_timesheets')).toHaveLength(0);
    expect(supabaseFalso.daTabela('project_member_months')).toHaveLength(0);
  });
});
