import { beforeEach, describe, expect, it, vi } from 'vitest';

// US-0077: contrato com a RPC de 20261202192000; divergência só aparece em runtime.

const rpcMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));
vi.mock('@/lib/formatters', () => ({ todayLocalDateString: () => '2026-12-02' }));

import { employeeVersionService } from '@/services/employeeVersionService';

describe('employeeVersionService.cancelScheduledVersion (US-0077)', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('chama cancel_scheduled_employee_version com a versão e o dia local de hoje', async () => {
    rpcMock.mockResolvedValue({ error: null });

    await employeeVersionService.cancelScheduledVersion('versao-1');

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith('cancel_scheduled_employee_version', {
      p_version_id: 'versao-1',
      p_today: '2026-12-02',
    });
  });

  it('repassa a mensagem do banco quando o cancelamento é recusado', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rpcMock.mockResolvedValue({
      error: { code: 'PU001', message: 'Só é possível cancelar marcos agendados para uma data futura.' },
    });

    await expect(employeeVersionService.cancelScheduledVersion('versao-1')).rejects.toThrow(
      'Só é possível cancelar marcos agendados para uma data futura.',
    );
  });
});
