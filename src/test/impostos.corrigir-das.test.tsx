import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LancarDasDialog } from '@/components/financeiro/LancarDasDialog';
import { aliquotaDoLancamento, comCampo, comDadosLidos, lancamentoDoDas } from '@/lib/financeiro/impostos';
import type { DadosLidosDoDas, DasDoMes, LancamentoDoDas } from '@/types/impostos';

/**
 * PR #137 — "Corrigir DAS": a alíquota gravada vem no campo e, antes, sobrevivia à mudança de
 * valor ou de receita (digitada ou lida do PDF), levando a alíquota errada aos orçamentos.
 */

const mutate = vi.fn();
const lerDas = vi.fn<(arquivo: File) => Promise<DadosLidosDoDas>>();

vi.mock('@/hooks/useImpostos', () => ({
  useSalvarDas: () => ({ mutate, isPending: false }),
}));

vi.mock('@/lib/financeiro/leituraDoDas', () => ({
  lerDas: (arquivo: File) => lerDas(arquivo),
}));

const DAS: DasDoMes = {
  id: 'das-outubro',
  apuracao: '2026-10-01',
  vencimento: '2026-11-20',
  valor: 6000,
  receitaBruta: 100000,
  aliquotaEfetiva: 6,
  pdfPath: 'tenant-1/2026-10-1.pdf',
};

function abrirCorrecao() {
  render(<LancarDasDialog open onOpenChange={vi.fn()} das={DAS} />);
}

function salvo(): { lancamento: LancamentoDoDas; original: unknown } {
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  return mutate.mock.calls[0][0];
}

describe('regra: a alíquota digitada não sobrevive a valor ou receita novos', () => {
  const corrigindo = lancamentoDoDas(DAS);

  it('corrigir a receita recalcula a alíquota (6.000 ÷ 120.000 = 5,00%)', () => {
    const l = comCampo(corrigindo, 'receitaBruta', '120.000,00');
    expect(l.aliquota).toBe('');
    expect(aliquotaDoLancamento(l)).toBe(5);
  });

  it('corrigir o valor recalcula a alíquota', () => {
    expect(aliquotaDoLancamento(comCampo(corrigindo, 'valor', '7.000,00'))).toBe(7);
  });

  it('PDF novo com valor e receita recalcula a alíquota', () => {
    const l = comDadosLidos(corrigindo, { valor: '6.000,00', receitaBruta: '120.000,00' });
    expect(aliquotaDoLancamento(l)).toBe(5);
  });

  it('alíquota digitada depois de valor e receita continua valendo', () => {
    expect(aliquotaDoLancamento(comCampo(corrigindo, 'aliquota', '5,5'))).toBe(5.5);
  });

  it('sem receita para calcular, a alíquota informada direto fica', () => {
    const soAliquota = { ...corrigindo, receitaBruta: '' };
    expect(aliquotaDoLancamento(comCampo(soAliquota, 'valor', '6.500,00'))).toBe(6);
  });

  it('PDF que repete o valor não apaga a alíquota', () => {
    expect(comDadosLidos(corrigindo, { valor: '6.000,00' }).aliquota).toBe('6,00');
  });
});

describe('Corrigir DAS (tela)', () => {
  beforeEach(() => {
    mutate.mockReset();
    lerDas.mockReset();
  });

  it('receita corrigida à mão salva 5,00%, não a alíquota gravada', () => {
    abrirCorrecao();
    expect(screen.getByLabelText('Alíquota efetiva')).toHaveValue('6,00');

    fireEvent.change(screen.getByLabelText('Receita bruta do mês'), { target: { value: '120.000,00' } });

    expect(screen.getByText(/Usar 5,00% nos próximos orçamentos/)).toBeInTheDocument();
    expect(aliquotaDoLancamento(salvo().lancamento)).toBe(5);
  });

  it('PDF lido na correção salva a alíquota do PDF', async () => {
    lerDas.mockResolvedValue({ valor: '6.000,00', receitaBruta: '120.000,00' });
    abrirCorrecao();

    const pdf = new File(['%PDF'], 'das.pdf', { type: 'application/pdf' });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [pdf] } });

    await waitFor(() => expect(screen.getByText(/Usar 5,00% nos próximos orçamentos/)).toBeInTheDocument());
    expect(aliquotaDoLancamento(salvo().lancamento)).toBe(5);
  });

  it('salva apontando para a linha corrigida', () => {
    abrirCorrecao();
    expect(salvo().original).toEqual(DAS);
  });
});
