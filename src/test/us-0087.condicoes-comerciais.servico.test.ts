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
import { comCondicoesComerciais, lerCondicoesComerciais } from '@/services/condicoesComerciaisService';
import { VIEW_DAS_CONDICOES_COMERCIAIS } from '@/types/condicoesComerciais';

/**
 * US-0087, cenário 2 — taxa de sucesso, parcelas e forma de pagamento: a tela pede pela view (que
 * só devolve a quem tem `financeiro:ler`) e nunca na tabela, onde `authenticated` não as lê.
 */

const selectsDe = (tabela: string) => supabaseFalso.daTabela(tabela).map((c) => String(chamadasDe(c, 'select')[0]?.[0] ?? ''));
const CONDICOES = /success_fee_percent|installments_count|payment_method/;

describe('leitura das condições comerciais', () => {
  beforeEach(() => supabaseFalso.limpar());

  it('pela view, por projeto', async () => {
    supabaseFalso.responder(VIEW_DAS_CONDICOES_COMERCIAIS, {
      data: [{ project_id: 'p1', payment_method: 'por_entrega', installments_count: 3, success_fee_percent: 5 }],
    });

    const condicoes = await lerCondicoesComerciais(['p1']);

    expect(condicoes.get('p1')).toEqual({ payment_method: 'por_entrega', installments_count: 3, success_fee_percent: 5 });
    expect(chamadasDe(supabaseFalso.daTabela(VIEW_DAS_CONDICOES_COMERCIAIS)[0], 'in')).toEqual([['project_id', ['p1']]]);
  });

  it('sem projeto, nem chama o banco', async () => {
    expect((await lerCondicoesComerciais([])).size).toBe(0);
    expect(supabaseFalso.daTabela(VIEW_DAS_CONDICOES_COMERCIAIS)).toHaveLength(0);
  });

  it('quem não lê o financeiro fica com as três nulas, e não com o padrão do banco', () => {
    expect(comCondicoesComerciais({ id: 'p1' }, undefined)).toEqual({
      id: 'p1', payment_method: null, installments_count: null, success_fee_percent: null,
    });
  });
});

describe('projectService e a tabela projects', () => {
  beforeEach(() => {
    supabaseFalso.limpar();
    supabaseFalso.responder('projects', { data: { id: 'p1', tenant_id: 't1', name: 'Compete', service_line: null } });
    supabaseFalso.responder('project_members', { data: [] });
    supabaseFalso.responder('project_installments', { data: [] });
  });

  it('getById completo: colunas explícitas na tabela e as condições da view', async () => {
    supabaseFalso.responder(VIEW_DAS_CONDICOES_COMERCIAIS, {
      data: [{ project_id: 'p1', payment_method: 'mensal', installments_count: 12, success_fee_percent: null }],
    });

    const projeto = await projectService.getById('p1', 't1');

    const pedido = selectsDe('projects')[0];
    expect(pedido).not.toMatch(/\*/);
    expect(pedido).not.toMatch(CONDICOES);
    expect(pedido).toMatch(/\bid, tenant_id, name\b/);
    expect(projeto?.payment_method).toBe('mensal');
    expect(projeto?.installments_count).toBe(12);
  });

  it('getById de quem não lê o financeiro: a view vem vazia e as condições ficam nulas', async () => {
    supabaseFalso.responder(VIEW_DAS_CONDICOES_COMERCIAIS, { data: [] });

    const projeto = await projectService.getById('p1', 't1');

    expect(projeto?.payment_method).toBeNull();
    expect(projeto?.installments_count).toBeNull();
    expect(projeto?.success_fee_percent).toBeNull();
  });

  it('listas, busca e o projeto do cliente não pedem * nem as condições', async () => {
    supabaseFalso.responder('projects', { data: [] });

    await projectService.getAll('t1', { isAdmin: true });
    await projectService.getByClient('c1', 't1');
    await projectService.search('Compete', 't1');

    for (const pedido of selectsDe('projects')) {
      expect(pedido).not.toMatch(/\*/);
      expect(pedido).not.toMatch(CONDICOES);
    }
  });

  it('criar e editar gravam as condições na tabela, mas o retorno vem com colunas explícitas', async () => {
    supabaseFalso.responder('projects', { data: { id: 'p1', name: 'Compete', service_line: null } });
    supabaseFalso.responder(VIEW_DAS_CONDICOES_COMERCIAIS, { data: [] });

    await projectService.create(
      { clientId: 'c1', managerId: 'e1', name: 'Compete', startDate: '2026-06-01', totalValue: 0, paymentMethod: 'por_entrega', installmentsCount: 3, dueDay: 10 },
      't1',
    );
    await projectService.update('p1', { name: 'Compete Minas', paymentMethod: 'mensal' });

    const [insercao, edicao] = supabaseFalso.daTabela('projects');
    expect(chamadasDe(insercao, 'insert')[0][0]).toMatchObject({ payment_method: 'por_entrega', installments_count: 3 });
    expect(chamadasDe(edicao, 'update')[0][0]).toMatchObject({ payment_method: 'mensal' });
    for (const consulta of [insercao, edicao]) {
      const retorno = String(chamadasDe(consulta, 'select')[0]?.[0] ?? '');
      expect(retorno.trim()).not.toBe('');
      expect(retorno).not.toMatch(/\*/);
      expect(retorno).not.toMatch(CONDICOES);
    }
  });

  it('refazer as parcelas sem o número novo usa o número gravado, lido da view', async () => {
    supabaseFalso.responder('projects', {
      data: { id: 'p1', name: 'Compete', service_line: null, first_invoice_date: '2026-07-01', due_day: 10, is_continuous: false },
    });
    supabaseFalso.responder('project_financials', { data: { total_value: 1200 } });
    supabaseFalso.responder(VIEW_DAS_CONDICOES_COMERCIAIS, {
      data: [{ project_id: 'p1', payment_method: 'mensal', installments_count: 3, success_fee_percent: null }],
    });
    supabaseFalso.responder('project_installments', { data: [], count: 0 });

    await projectService.update('p1', { dueDay: 15 });

    expect(supabaseFalso.daTabela(VIEW_DAS_CONDICOES_COMERCIAIS)).toHaveLength(1);
    const insercoes = supabaseFalso.daTabela('project_installments').flatMap((c) => chamadasDe(c, 'insert'));
    expect((insercoes[0][0] as unknown[]).length).toBe(3);
  });
});
