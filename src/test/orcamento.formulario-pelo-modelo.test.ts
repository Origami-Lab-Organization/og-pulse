import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * O modelo decide o formulário (US-0058). Ao abrir um orçamento gravado, o hook aplica o formulário do
 * modelo salvo: isso não é troca de modelo e não pode desfazer o que o carregamento marcou (ex.: a
 * Cortesia contínua). Só a troca feita depois do carregamento é troca.
 */

const { modelos } = vi.hoisted(() => ({
  modelos: [
    { id: 'cortesia', serviceId: 's', formas: ['courtesy'], isActive: true },
    { id: 'fixo', serviceId: 's', formas: ['fixed'], isActive: true },
    { id: 'hora', serviceId: 's', formas: ['hourly'], isActive: true },
  ],
}));
vi.mock('@/hooks/useServiceRevenueModels', () => ({ useServiceRevenueModels: () => ({ data: modelos }) }));
vi.mock('@/hooks/useServices', () => ({ useServices: () => ({ data: [] }) }));

import { useFormularioPeloModelo } from '@/hooks/useDadosComerciaisDoOrcamento';

describe('useFormularioPeloModelo', () => {
  it('o primeiro modelo aplicado (carregamento) não é troca; os seguintes são', () => {
    const aplicar = vi.fn();
    const { rerender } = renderHook(({ id }) => useFormularioPeloModelo(id, aplicar), { initialProps: { id: '' } });
    expect(aplicar).not.toHaveBeenCalled();
    rerender({ id: 'cortesia' });
    expect(aplicar).toHaveBeenLastCalledWith('no_revenue', false);
    rerender({ id: 'fixo' });
    expect(aplicar).toHaveBeenLastCalledWith('fixed_scope', true);
    rerender({ id: 'hora' });
    expect(aplicar).toHaveBeenLastCalledWith('hourly', true);
    expect(aplicar).toHaveBeenCalledTimes(3);
  });

  it('re-render com o mesmo modelo não reaplica', () => {
    const aplicar = vi.fn();
    const { rerender } = renderHook(({ id }) => useFormularioPeloModelo(id, aplicar), { initialProps: { id: 'cortesia' } });
    rerender({ id: 'cortesia' });
    expect(aplicar).toHaveBeenCalledTimes(1);
  });
});
