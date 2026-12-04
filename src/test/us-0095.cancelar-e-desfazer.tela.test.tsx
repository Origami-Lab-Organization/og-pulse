import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FaseDoProjeto } from '@/types/encerramento';

/**
 * US-0095, cenário 6: "Desfazer cancelamento" volta o projeto à fase guardada (a função do banco faz
 * o resto: tira a marca e guarda quem desfez e quando). Quem vê a ação é decidido na tela do projeto
 * (project-detail.pm-permissions.test.tsx).
 */
const desfazer = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('@/hooks/useProjects', () => ({
  useDesfazerCancelamento: () => ({ mutateAsync: desfazer, isPending: false }),
}));

import { DesfazerCancelamento } from '@/components/projects/detail/cancelamento/DesfazerCancelamento';

describe('Desfazer cancelamento', () => {
  it('pergunta, diz para que fase volta e desfaz o projeto', async () => {
    render(<DesfazerCancelamento projectId="p-1" projectName="Portal Nuno" fase={FaseDoProjeto.ENTREGA_DE_VALOR} />);

    fireEvent.click(screen.getByRole('button', { name: 'Desfazer cancelamento' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText('Desfazer o cancelamento de “Portal Nuno”?')).toBeInTheDocument();
    expect(within(dialogo).getByText('O projeto volta a Entrega de Valor.')).toBeInTheDocument();

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Desfazer cancelamento' }));
    await waitFor(() => expect(desfazer).toHaveBeenCalledWith('p-1'));
  });
});
