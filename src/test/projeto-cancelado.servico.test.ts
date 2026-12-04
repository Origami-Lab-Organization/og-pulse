import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseFalso } from './supabaseFalso';

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { projectService } from '@/services/projectService';

/**
 * US-0088, cenário 5, e US-0095, cenários 3 e 6: cancelar e desfazer passam pelas funções do banco,
 * que guardam a marca, a pessoa e mantêm a fase. A tela não escreve status nem fase.
 */
describe('projectService.cancelar', () => {
  beforeEach(() => supabaseFalso.limpar());

  it('chama cancelar_projeto com a data informada, o motivo e a observação', async () => {
    await projectService.cancelar('projeto-1', { reason: 'scope_change', notes: 'cliente pausou', cancelledAt: '2026-12-17' });

    expect(supabaseFalso.rpcs).toEqual([
      {
        nome: 'cancelar_projeto',
        args: { p_project_id: 'projeto-1', p_data: '2026-12-17', p_motivo: 'scope_change', p_observacao: 'cliente pausou' },
      },
    ]);
    expect(supabaseFalso.daTabela('projects')).toHaveLength(0);
  });

  it('sem observação manda nulo', async () => {
    await projectService.cancelar('projeto-1', { reason: 'other', notes: '', cancelledAt: '2026-12-17' });
    expect(supabaseFalso.rpcs[0].args).toMatchObject({ p_observacao: null });
  });

  it('a recusa do banco (PU001) sobe para a tela', async () => {
    supabaseFalso.responder('rpc:cancelar_projeto', { data: null, error: { message: 'A data do cancelamento não pode ser futura.', code: 'PU001' } });
    await expect(
      projectService.cancelar('projeto-1', { reason: 'other', notes: '', cancelledAt: '2030-01-01' }),
    ).rejects.toMatchObject({ code: 'PU001' });
  });
});

describe('projectService.desfazerCancelamento', () => {
  beforeEach(() => supabaseFalso.limpar());

  it('chama desfazer_cancelamento_do_projeto com o projeto', async () => {
    await projectService.desfazerCancelamento('projeto-1');
    expect(supabaseFalso.rpcs).toEqual([{ nome: 'desfazer_cancelamento_do_projeto', args: { p_project_id: 'projeto-1' } }]);
  });

  it('a recusa do banco (só o admin desfaz) sobe para a tela', async () => {
    supabaseFalso.responder('rpc:desfazer_cancelamento_do_projeto', { data: null, error: { message: 'Só o admin desfaz o cancelamento.', code: 'PU001' } });
    await expect(projectService.desfazerCancelamento('projeto-1')).rejects.toMatchObject({ code: 'PU001' });
  });
});
