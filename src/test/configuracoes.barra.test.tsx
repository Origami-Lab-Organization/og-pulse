import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ALVO_DAS_ACOES_ID } from '@/components/layout/AcoesDaPagina';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';

/** US-0069, cenários 1 e 2: Salvar só com alteração e "+ Novo" sempre na barra do topo. */

function comBarra(ui: React.ReactNode) {
  return render(
    <>
      <header>
        <div id={ALVO_DAS_ACOES_ID} data-testid="barra" />
      </header>
      <main data-testid="conteudo">{ui}</main>
    </>,
  );
}

describe('barra de salvar', () => {
  it('sem alteração, não aparece', () => {
    comBarra(<BarraDeSalvar sujo={false} onSalvar={vi.fn()} onDescartar={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  });

  it('com alteração, aparece na barra do topo, não no conteúdo', () => {
    const salvar = vi.fn();
    const descartar = vi.fn();
    comBarra(<BarraDeSalvar sujo onSalvar={salvar} onDescartar={descartar} />);
    const barra = screen.getByTestId('barra');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(salvar).toHaveBeenCalled();
    expect(descartar).toHaveBeenCalled();
    expect(barra).toContainElement(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByTestId('conteudo')).toBeEmptyDOMElement();
  });

  it('salvando, os botões travam', () => {
    comBarra(<BarraDeSalvar sujo salvando onSalvar={vi.fn()} onDescartar={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeDisabled();
  });

  it('com vigência, o campo vem junto', () => {
    comBarra(<BarraDeSalvar sujo onSalvar={vi.fn()} onDescartar={vi.fn()} vigencia={<input aria-label="Vale a partir de" />} rotuloSalvar="Salvar nova versão" />);
    expect(screen.getByTestId('barra')).toContainElement(screen.getByLabelText('Vale a partir de'));
    expect(screen.getByRole('button', { name: 'Salvar nova versão' })).toBeInTheDocument();
  });
});

describe('botão novo', () => {
  it('fica na barra do topo', () => {
    const novo = vi.fn();
    comBarra(<BotaoNovo rotulo="Feriado ou folga" onClick={novo} />);
    const botao = screen.getByRole('button', { name: 'Feriado ou folga' });
    expect(screen.getByTestId('barra')).toContainElement(botao);
    fireEvent.click(botao);
    expect(novo).toHaveBeenCalled();
  });
});
