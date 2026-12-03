import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chamadasDe, supabaseFalso } from './supabaseFalso';

vi.mock('@/integrations/supabase/client', async () => ({ supabase: (await import('./supabaseFalso')).supabaseFalso.client }));

import { projectService } from '@/services/projectService';

/** US-0088, cenário 5: "Marcar como cancelado" grava a data informada, não a do clique. */
describe('projectService.archive', () => {
  beforeEach(() => supabaseFalso.limpar());

  it('grava status cancelado, fora do portfólio, com o motivo e a data do cancelamento', async () => {
    await projectService.archive('projeto-1', { reason: 'escopo', notes: 'cliente pausou', cancelledAt: '2026-12-17', cancelledBy: 'u-1' });

    const [consulta] = supabaseFalso.daTabela('projects');
    expect(chamadasDe(consulta, 'update')[0][0]).toEqual({
      status: 'cancelled',
      portfolio_stage: 'completed',
      cancellation_reason: 'escopo',
      cancellation_notes: 'cliente pausou',
      cancelled_at: '2026-12-17T12:00:00.000Z',
      cancelled_by: 'u-1',
    });
    expect(chamadasDe(consulta, 'eq')).toEqual([['id', 'projeto-1']]);
  });

  it('a recusa do banco (PU001) sobe para a tela', async () => {
    supabaseFalso.responder('projects', { error: { message: 'A data do cancelamento não pode ser futura.', code: 'PU001' } });
    await expect(
      projectService.archive('projeto-1', { reason: 'escopo', notes: '', cancelledAt: '2030-01-01', cancelledBy: 'u-1' }),
    ).rejects.toMatchObject({ code: 'PU001' });
  });
});
