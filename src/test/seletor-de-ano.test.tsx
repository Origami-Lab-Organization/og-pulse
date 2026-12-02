import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SeletorDeAno } from '@/components/layout/SeletorDeAno';
import { ANOS_A_FRENTE, anoMaisAntigo, anoMaisRecente, anosDoIntervalo, intervaloDeAnos } from '@/lib/layout/seletorDeAno';
import type { SeletorDeAnoProps } from '@/types/layout';

/**
 * US-0081 — o seletor de ano único (Victor, 02/12/2026): só a lista, do primeiro ano com dado (ou
 * do atual) até o atual + 3, igual em todas as telas; vai além só se a tela já tiver dado depois.
 */

Element.prototype.scrollIntoView ??= () => {};

describe('intervaloDeAnos', () => {
  it('do primeiro ano com dado até o atual + 3', () => {
    expect(ANOS_A_FRENTE).toBe(3);
    expect(intervaloDeAnos({ primeiroComDado: 2024, atual: 2027 })).toEqual({ min: 2024, max: 2030 });
  });

  it('sem dado, ou com dado só no futuro, o mínimo é o atual', () => {
    expect(intervaloDeAnos({ primeiroComDado: null, atual: 2027 })).toEqual({ min: 2027, max: 2030 });
    expect(intervaloDeAnos({ primeiroComDado: undefined, atual: 2027 })).toEqual({ min: 2027, max: 2030 });
    expect(intervaloDeAnos({ primeiroComDado: 2029, atual: 2027 })).toEqual({ min: 2027, max: 2030 });
  });

  it('dado depois do atual + 3 leva o máximo até o último ano com dado; antes, não muda nada', () => {
    expect(intervaloDeAnos({ primeiroComDado: 2025, ultimoComDado: 2033, atual: 2027 })).toEqual({ min: 2025, max: 2033 });
    expect(intervaloDeAnos({ primeiroComDado: 2025, ultimoComDado: 2028, atual: 2027 })).toEqual({ min: 2025, max: 2030 });
    expect(intervaloDeAnos({ primeiroComDado: 2025, ultimoComDado: null, atual: 2027 })).toEqual({ min: 2025, max: 2030 });
  });

  it('a lista vai do mais recente para trás', () => {
    expect(anosDoIntervalo({ min: 2025, max: 2028 })).toEqual([2028, 2027, 2026, 2025]);
    expect(anosDoIntervalo({ min: 2027, max: 2027 })).toEqual([2027]);
    expect(anosDoIntervalo({ min: 2028, max: 2027 })).toEqual([]);
  });

  it('o ano mais antigo e o mais recente entre datas e anos; nada válido é null', () => {
    const datas = ['2026-03-01', null, '2024-12-31', 2025, undefined, '2031-01-01'];
    expect(anoMaisAntigo(datas)).toBe(2024);
    expect(anoMaisRecente(datas)).toBe(2031);
    expect(anoMaisAntigo([null, undefined, ''])).toBeNull();
    expect(anoMaisRecente([])).toBeNull();
  });
});

function Controlado(props: Partial<SeletorDeAnoProps> & { inicial?: number; aoMudar?: (ano: number) => void }) {
  const { inicial = 2027, aoMudar, ...resto } = props;
  const [ano, setAno] = useState(inicial);
  return (
    <SeletorDeAno
      min={2024}
      max={2030}
      rotuloAcessivel="Ano"
      {...resto}
      valor={ano}
      onChange={(novo) => {
        aoMudar?.(novo);
        setAno(novo);
      }}
    />
  );
}

const lista = () => screen.getByRole('combobox', { name: 'Ano' });
function abrirLista() {
  fireEvent.keyDown(lista(), { key: 'Enter' });
  return within(screen.getByRole('listbox'));
}
const opcoes = () => within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent);

describe('SeletorDeAno', () => {
  it('é só a lista: nome acessível, altura da barra, o ano à vista e nenhuma seta', () => {
    render(<Controlado />);
    expect(lista()).toHaveTextContent('2027');
    expect(lista()).toHaveClass('h-9');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Ano anterior|Próximo ano/ })).toBeNull();
  });

  it('a lista mostra só o intervalo, do mais recente para trás, com o ano mostrado marcado e sem "Ano atual"', () => {
    render(<Controlado inicial={2025} />);
    abrirLista();
    expect(opcoes()).toEqual(['2030', '2029', '2028', '2027', '2026', '2025', '2024']);
    // O ano mostrado é o marcado (com o ✓); o Radix guarda isso no data-state.
    expect(screen.getByRole('option', { name: '2025' })).toHaveAttribute('data-state', 'checked');
    expect(screen.getByRole('option', { name: '2026' })).toHaveAttribute('data-state', 'unchecked');
    expect(opcoes()).not.toContain('Ano atual');
  });

  it('escolher um ano na lista muda o valor', () => {
    const aoMudar = vi.fn();
    render(<Controlado aoMudar={aoMudar} />);
    fireEvent.click(abrirLista().getByRole('option', { name: '2029' }));
    expect(aoMudar).toHaveBeenCalledWith(2029);
    expect(lista()).toHaveTextContent('2029');
  });

  it('teclado: setas navegam na lista, Enter escolhe e Esc fecha sem mudar', async () => {
    const aoMudar = vi.fn();
    render(<Controlado aoMudar={aoMudar} />);
    abrirLista();
    await waitFor(() => expect(screen.getByRole('option', { name: '2027' })).toHaveFocus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('option', { name: '2026' })).toHaveFocus());
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(aoMudar).toHaveBeenCalledWith(2026);
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(lista()).toHaveTextContent('2026');

    abrirLista();
    await waitFor(() => expect(screen.getByRole('option', { name: '2026' })).toHaveFocus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    act(() => {
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    });
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(aoMudar).toHaveBeenCalledTimes(1);
    expect(lista()).toHaveTextContent('2026');
  });

  it('foco visível no gatilho (anel do tema)', () => {
    render(<Controlado />);
    expect(lista().className).toMatch(/focus:ring-2/);
  });

  it('desativado trava a lista', () => {
    render(<Controlado desativado />);
    expect(lista()).toBeDisabled();
  });
});
