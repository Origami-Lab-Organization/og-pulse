import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BarraDaLista } from '@/components/layout/BarraDaLista';
import { CampoDeBusca } from '@/components/layout/CampoDeBusca';

/** Padrão de busca, filtros e toggles das listas (Victor, 02/12/2026). */

function BuscaControlada(props: { inicial?: string; onEscFora?: () => void }) {
  const [valor, setValor] = useState(props.inicial ?? '');
  return (
    <div onKeyDown={(e) => e.key === 'Escape' && props.onEscFora?.()}>
      <CampoDeBusca valor={valor} onChange={setValor} rotuloAcessivel="Buscar papel" placeholder="Buscar papel" />
    </div>
  );
}

const campo = () => screen.getByRole('searchbox', { name: 'Buscar papel' });

describe('CampoDeBusca', () => {
  it('tem o aria-label pedido e o placeholder curto', () => {
    render(<BuscaControlada />);
    expect(campo()).toHaveAttribute('aria-label', 'Buscar papel');
    expect(campo()).toHaveAttribute('placeholder', 'Buscar papel');
  });

  it('digitar muda o valor', () => {
    render(<BuscaControlada />);
    fireEvent.change(campo(), { target: { value: 'consul' } });
    expect(campo()).toHaveValue('consul');
  });

  it('sem texto, não mostra o "x"', () => {
    render(<BuscaControlada />);
    expect(screen.queryByRole('button', { name: 'Limpar a busca' })).toBeNull();
  });

  it('o "x" limpa e devolve o foco ao campo', () => {
    render(<BuscaControlada inicial="consul" />);
    const x = screen.getByRole('button', { name: 'Limpar a busca' });
    x.focus();
    fireEvent.click(x);
    expect(campo()).toHaveValue('');
    expect(campo()).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Limpar a busca' })).toBeNull();
  });

  it('Esc limpa, e com texto não passa adiante (não fecha diálogo em volta)', () => {
    const escFora = vi.fn();
    render(<BuscaControlada inicial="consul" onEscFora={escFora} />);
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(campo()).toHaveValue('');
    expect(escFora).not.toHaveBeenCalled();
  });

  it('Esc com o campo vazio segue adiante', () => {
    const escFora = vi.fn();
    render(<BuscaControlada onEscFora={escFora} />);
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(escFora).toHaveBeenCalledTimes(1);
  });

  it('a mesma altura dos botões pequenos e dos filtros (h-9)', () => {
    render(<BuscaControlada />);
    expect(campo()).toHaveClass('h-9');
    expect(campo().parentElement).toHaveClass('w-full', 'sm:max-w-xs');
  });
});

describe('BarraDaLista', () => {
  it('busca primeiro, depois filtros e toggles, e o total por último, à direita', () => {
    render(
      <BarraDaLista
        rotuloAcessivel="Filtros da lista"
        total="12 papéis"
        busca={<CampoDeBusca valor="" onChange={() => undefined} rotuloAcessivel="Buscar papel" />}
      >
        <button type="button">Situação</button>
        <button type="button">Perfil</button>
      </BarraDaLista>,
    );
    const barra = screen.getByRole('group', { name: 'Filtros da lista' });
    expect(barra).toHaveClass('flex', 'flex-wrap', 'items-center', 'gap-2');
    const filhos = Array.from(barra.children);
    expect(filhos[0]).toContainElement(screen.getByRole('searchbox', { name: 'Buscar papel' }));
    expect(filhos[1]).toBe(screen.getByRole('button', { name: 'Situação' }));
    expect(filhos[2]).toBe(screen.getByRole('button', { name: 'Perfil' }));
    expect(filhos[3]).toHaveTextContent('12 papéis');
    expect(filhos[3]).toHaveClass('ml-auto');
  });

  it('sem total, não reserva lugar à direita; total 0 aparece', () => {
    const { container, rerender } = render(
      <BarraDaLista>
        <button type="button">Ano</button>
      </BarraDaLista>,
    );
    expect(container.querySelector('[data-total]')).toBeNull();
    rerender(
      <BarraDaLista total={0}>
        <button type="button">Ano</button>
      </BarraDaLista>,
    );
    expect(container.querySelector('[data-total]')).toHaveTextContent('0');
  });
});
