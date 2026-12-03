import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { rotuloParaSair } from '@/lib/botoes';
import { MenuDaLinha } from '@/components/ui/menu-da-linha';

/**
 * Padrão de botões (Victor, 02/12/2026), US-0080: as peças base. `Button` com `carregando` e os
 * tamanhos de ícone, a confirmação única (`ConfirmarAcao`) e o ⋯ das linhas (`MenuDaLinha`).
 */

const abrirMenu = (nome: string) => fireEvent.keyDown(screen.getByRole('button', { name: nome }), { key: 'Enter' });

describe('Button', () => {
  it('carregando troca o ícone pelo spinner, trava o botão e mantém o rótulo', () => {
    render(
      <Button carregando>
        <Plus data-testid="icone" />
        Salvar
      </Button>,
    );
    const botao = screen.getByRole('button', { name: 'Salvar' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('icone')).not.toBeInTheDocument();
    expect(botao.querySelector('[data-carregando]')).toHaveClass('animate-spin');
    expect(botao).toHaveTextContent(/^Salvar$/);
  });

  it('carregando sem ícone põe o spinner antes do rótulo', () => {
    render(<Button carregando>Excluir</Button>);
    const botao = screen.getByRole('button', { name: 'Excluir' });
    expect(botao.firstElementChild).toHaveAttribute('data-carregando');
    expect(botao).toHaveTextContent('Excluir');
  });

  it('sem carregando fica como sempre foi', () => {
    render(
      <Button>
        <Plus data-testid="icone" />
        Salvar
      </Button>,
    );
    const botao = screen.getByRole('button', { name: 'Salvar' });
    expect(botao).toBeEnabled();
    expect(botao).not.toHaveAttribute('aria-busy');
    expect(screen.getByTestId('icone')).toBeInTheDocument();
  });

  it('tem os tamanhos de ícone de 36px (barras) e 32px (linhas)', () => {
    render(
      <>
        <Button size="icone" aria-label="Barra">
          <Pencil />
        </Button>
        <Button size="icone-sm" aria-label="Linha">
          <Pencil />
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Barra' })).toHaveClass('h-9', 'w-9');
    expect(screen.getByRole('button', { name: 'Linha' })).toHaveClass('h-8', 'w-8');
  });
});

describe('ConfirmarAcao', () => {
  const comGatilho = (onConfirmar: () => void | Promise<unknown>, extra: Partial<Parameters<typeof ConfirmarAcao>[0]> = {}) =>
    render(
      <ConfirmarAcao
        titulo="Excluir “Licença de software”?"
        descricao="O custo sai do projeto e da margem."
        rotuloConfirmar="Excluir"
        onConfirmar={onConfirmar}
        gatilho={<Button>Abrir</Button>}
        {...extra}
      />,
    );

  it('pergunta, com o foco inicial no Cancelar e o botão perigo vermelho', () => {
    comGatilho(vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialogo = screen.getByRole('alertdialog', { name: 'Excluir “Licença de software”?' });
    expect(dialogo).toHaveTextContent('O custo sai do projeto e da margem.');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    const excluir = screen.getByRole('button', { name: 'Excluir' });
    expect(excluir).toHaveClass('bg-destructive', 'hover:bg-destructive-hover');
    expect(excluir.className).not.toMatch(/bg-primary|\/90/);
  });

  it('Cancelar fecha sem chamar a ação', () => {
    const onConfirmar = vi.fn();
    comGatilho(onConfirmar);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onConfirmar).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('ao lado de uma ação que cancela, sair é Voltar, com o foco, e não chama a ação', () => {
    const onConfirmar = vi.fn();
    comGatilho(onConfirmar, { titulo: 'Cancelar a solicitação?', rotuloConfirmar: 'Cancelar solicitação' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const voltar = screen.getByRole('button', { name: 'Voltar' });
    expect(voltar).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    fireEvent.click(voltar);
    expect(onConfirmar).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('rotuloParaSair: Voltar só quando a ação cancela', () => {
    expect(rotuloParaSair('Excluir')).toBe('Cancelar');
    expect(rotuloParaSair('Cancelar custo')).toBe('Voltar');
    expect(rotuloParaSair('Marcar como cancelado')).toBe('Voltar');
  });

  it('confirmar chama a ação, carrega enquanto ela roda e fecha ao terminar', async () => {
    let terminar: () => void = () => {};
    const onConfirmar = vi.fn(() => new Promise<void>((resolve) => (terminar = resolve)));
    comGatilho(onConfirmar);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Excluir' })).toHaveAttribute('aria-busy', 'true');
    await act(async () => terminar());
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('se a ação falha, a confirmação fica aberta', async () => {
    comGatilho(vi.fn().mockRejectedValue(new Error('falhou')));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Excluir' })).toBeEnabled());
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('carregando de fora trava o botão', () => {
    comGatilho(vi.fn(), { carregando: true });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeDisabled();
  });

  it('sem perigo, o botão é o primário (confirmação não destrutiva)', () => {
    comGatilho(vi.fn(), { perigo: false, titulo: 'Reabrir março?', rotuloConfirmar: 'Reabrir mês' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const reabrir = screen.getByRole('button', { name: 'Reabrir mês' });
    expect(reabrir).toHaveClass('bg-primary');
    expect(reabrir).not.toHaveClass('bg-destructive');
  });

  it('na forma controlada, quem abre e fecha é a tela', async () => {
    const onAbertoChange = vi.fn();
    const onConfirmar = vi.fn();
    render(
      <ConfirmarAcao aberto titulo="Remover “Ana”?" rotuloConfirmar="Remover" onConfirmar={onConfirmar} onAbertoChange={onAbertoChange} />,
    );
    expect(screen.getByRole('alertdialog', { name: 'Remover “Ana”?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(onAbertoChange).toHaveBeenCalledWith(false));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });
});

describe('MenuDaLinha', () => {
  it('tem nome acessível, itens comuns e o perigo por último, separado e vermelho', () => {
    const editar = vi.fn();
    render(
      <MenuDaLinha
        rotuloAcessivel="Mais ações de Licença de software"
        itens={[{ rotulo: 'Editar', icone: Pencil, onSelecionar: editar }]}
        perigo={{ rotulo: 'Excluir', icone: Trash2, onSelecionar: vi.fn() }}
      />,
    );
    const gatilho = screen.getByRole('button', { name: 'Mais ações de Licença de software' });
    expect(gatilho).toHaveClass('h-8', 'w-8');
    abrirMenu('Mais ações de Licença de software');
    const itens = screen.getAllByRole('menuitem');
    expect(itens.map((i) => i.textContent)).toEqual(['Editar', 'Excluir']);
    expect(itens[1]).toHaveClass('text-destructive');
    expect(screen.getByRole('separator')).toBeInTheDocument();
    fireEvent.click(itens[0]);
    expect(editar).toHaveBeenCalledTimes(1);
  });

  it('o perigo com confirmação abre o ConfirmarAcao e só age depois dele', async () => {
    const onConfirmar = vi.fn();
    render(
      <MenuDaLinha
        rotuloAcessivel="Mais ações de Deslocamento"
        perigo={{ rotulo: 'Excluir', confirmacao: { titulo: 'Excluir “Deslocamento”?', rotuloConfirmar: 'Excluir', onConfirmar } }}
      />,
    );
    abrirMenu('Mais ações de Deslocamento');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    expect(onConfirmar).not.toHaveBeenCalled();
    const dialogo = await screen.findByRole('alertdialog', { name: 'Excluir “Deslocamento”?' });
    expect(dialogo).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(onConfirmar).toHaveBeenCalledTimes(1));
  });
});
