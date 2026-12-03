import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, format } from 'date-fns';
import { ProjectRemoveDialog } from '@/components/projects/ProjectRemoveDialog';
import { MotivoDoArquivamento } from '@/lib/projetoRemocao.constants';

const HOJE = format(new Date(), 'yyyy-MM-dd');
const AMANHA = format(addDays(new Date(), 1), 'yyyy-MM-dd');
const INICIO = '2026-01-05';

/**
 * US-0088, cenário 5: "Marcar como cancelado" pede a data do cancelamento, já com hoje, nem futura
 * nem anterior ao início do projeto.
 *
 * US-0085, cenário 3: com lançamento (hora, custo pago, parcela faturada ou recebida) o diálogo não
 * exclui e oferece "Marcar como cancelado", com motivo; sem lançamento, exclui como antes (justificativa quando há
 * atividade). A regra de "tem lançamento" é do banco; aqui ela chega pelo service.
 */

const servico = vi.hoisted(() => ({
  temLancamento: vi.fn<(id: string) => Promise<boolean>>(),
  hasActivity: vi.fn<(id: string) => Promise<boolean>>(),
}));

vi.mock('@/services/projectService', () => ({ projectService: servico }));

Element.prototype.scrollIntoView ??= () => {};

function renderizar(onDelete = vi.fn(), onArchive = vi.fn(), startDate = INICIO) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const envolver = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
  );
  render(
    <ProjectRemoveDialog
      open
      onOpenChange={vi.fn()}
      projectId="projeto-1"
      projectName="Alpha"
      startDate={startDate}
      onDelete={onDelete}
      onArchive={onArchive}
    />,
    { wrapper: envolver },
  );
  return { onDelete, onArchive };
}

const confirmacao = () => screen.getByRole('alertdialog');

describe('ProjectRemoveDialog', () => {
  beforeEach(() => {
    servico.temLancamento.mockReset();
    servico.hasActivity.mockReset();
    servico.hasActivity.mockResolvedValue(false);
  });

  it('com lançamento, não exclui: oferece Marcar como cancelado, sem vermelho, e exige o motivo', async () => {
    servico.temLancamento.mockResolvedValue(true);
    const { onArchive, onDelete } = renderizar();

    expect(await screen.findByRole('heading', { name: 'Marcar “Alpha” como cancelado?' })).toBeInTheDocument();
    const dialogo = within(confirmacao());
    expect(dialogo.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    const arquivar = dialogo.getByRole('button', { name: 'Marcar como cancelado' });
    expect(arquivar).toBeDisabled();
    expect(arquivar).not.toHaveClass('bg-destructive');
    // Ao lado de "Marcar como cancelado", sair é "Voltar", não "Cancelar" (Victor Couto, 03/12/2026).
    expect(dialogo.getByRole('button', { name: 'Voltar' })).toBeInTheDocument();
    expect(dialogo.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();

    fireEvent.keyDown(dialogo.getByRole('combobox'), { key: 'Enter' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Mudança de escopo' }));
    fireEvent.change(dialogo.getByLabelText('Observação'), { target: { value: '  cliente pausou  ' } });
    expect(arquivar).toBeEnabled();

    fireEvent.click(arquivar);
    await waitFor(() => expect(onArchive).toHaveBeenCalledWith(MotivoDoArquivamento.Escopo, 'cliente pausou', HOJE));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('a data do cancelamento vem com hoje e vai junto com o motivo', async () => {
    servico.temLancamento.mockResolvedValue(true);
    const { onArchive } = renderizar();

    const data = await screen.findByLabelText(/Data do cancelamento/);
    expect(data).toHaveValue(HOJE);
    expect(data).toHaveAttribute('min', INICIO);
    expect(data).toHaveAttribute('max', HOJE);

    const dialogo = within(confirmacao());
    fireEvent.keyDown(dialogo.getByRole('combobox'), { key: 'Enter' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Mudança de escopo' }));
    fireEvent.change(data, { target: { value: '2026-03-10' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Marcar como cancelado' }));

    await waitFor(() => expect(onArchive).toHaveBeenCalledWith(MotivoDoArquivamento.Escopo, '', '2026-03-10'));
  });

  it('data futura ou antes do início do projeto não deixa marcar como cancelado', async () => {
    servico.temLancamento.mockResolvedValue(true);
    renderizar();

    const data = await screen.findByLabelText(/Data do cancelamento/);
    const dialogo = within(confirmacao());
    fireEvent.keyDown(dialogo.getByRole('combobox'), { key: 'Enter' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Mudança de escopo' }));
    const marcar = dialogo.getByRole('button', { name: 'Marcar como cancelado' });
    expect(marcar).toBeEnabled();

    fireEvent.change(data, { target: { value: AMANHA } });
    expect(dialogo.getByText('A data do cancelamento não pode ser futura.')).toBeInTheDocument();
    expect(marcar).toBeDisabled();

    fireEvent.change(data, { target: { value: '2026-01-04' } });
    expect(dialogo.getByText('A data do cancelamento não pode ser anterior ao início do projeto.')).toBeInTheDocument();
    expect(marcar).toBeDisabled();

    fireEvent.change(data, { target: { value: '' } });
    expect(dialogo.getByText('Escolha a data do cancelamento.')).toBeInTheDocument();
    expect(marcar).toBeDisabled();
  });

  it('projeto que ainda não começou: Marcar como cancelado travado, com o porquê na dica e sem campos', async () => {
    servico.temLancamento.mockResolvedValue(true);
    const { onArchive } = renderizar(vi.fn(), vi.fn(), AMANHA);

    expect(await screen.findByRole('heading', { name: 'Marcar “Alpha” como cancelado?' })).toBeInTheDocument();
    const dialogo = within(confirmacao());
    const marcar = dialogo.getByRole('button', { name: 'Marcar como cancelado' });
    expect(marcar).toBeDisabled();
    expect(marcar).toHaveAccessibleDescription('O projeto ainda não começou e não pode ser marcado como cancelado.');
    expect(dialogo.queryByLabelText(/Data do cancelamento/)).not.toBeInTheDocument();
    expect(dialogo.queryByRole('combobox')).not.toBeInTheDocument();
    expect(dialogo.getByRole('button', { name: 'Voltar' })).toBeInTheDocument();

    // A dica aparece ao focar o invólucro do botão travado.
    fireEvent.focus(marcar.parentElement!);
    expect((await screen.findAllByText('O projeto ainda não começou e não pode ser marcado como cancelado.')).length).toBeGreaterThan(1);
    fireEvent.click(marcar);
    expect(onArchive).not.toHaveBeenCalled();
  });

  it('projeto que ainda não começou e sem lançamento cai em Excluir', async () => {
    servico.temLancamento.mockResolvedValue(false);
    renderizar(vi.fn(), vi.fn(), AMANHA);

    expect(await screen.findByRole('heading', { name: 'Excluir “Alpha”?' })).toBeInTheDocument();
  });

  it('sem lançamento e sem atividade, exclui direto com o verbo em vermelho', async () => {
    servico.temLancamento.mockResolvedValue(false);
    const { onDelete, onArchive } = renderizar();

    expect(await screen.findByRole('heading', { name: 'Excluir “Alpha”?' })).toBeInTheDocument();
    const excluir = within(confirmacao()).getByRole('button', { name: 'Excluir' });
    await waitFor(() => expect(excluir).toBeEnabled());
    expect(excluir).toHaveClass('bg-destructive');
    expect(screen.queryByLabelText(/Justificativa/)).not.toBeInTheDocument();

    fireEvent.click(excluir);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    expect(onArchive).not.toHaveBeenCalled();
  });

  it('sem lançamento mas com atividade, exclui só com justificativa de 10 caracteres', async () => {
    servico.temLancamento.mockResolvedValue(false);
    servico.hasActivity.mockResolvedValue(true);
    const { onDelete } = renderizar();

    const campo = await screen.findByLabelText(/Justificativa para exclusão/);
    const excluir = within(confirmacao()).getByRole('button', { name: 'Excluir' });
    expect(excluir).toBeDisabled();

    fireEvent.change(campo, { target: { value: 'curta' } });
    expect(excluir).toBeDisabled();
    fireEvent.change(campo, { target: { value: 'criado por engano' } });
    expect(excluir).toBeEnabled();

    fireEvent.click(excluir);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });

  it('sem conseguir confirmar se há lançamento, fica no caminho que não apaga: Marcar como cancelado', async () => {
    servico.temLancamento.mockRejectedValue(new Error('rede'));
    renderizar();

    expect(await screen.findByRole('heading', { name: 'Marcar “Alpha” como cancelado?' })).toBeInTheDocument();
    expect(within(confirmacao()).queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
  });

  it('enquanto confere, não deixa excluir', () => {
    servico.temLancamento.mockReturnValue(new Promise(() => {}));
    renderizar();

    expect(within(confirmacao()).getByRole('button', { name: 'Excluir' })).toBeDisabled();
  });
});
