import type { ParteDoPreco } from '@/types/configuracaoTelas';

/**
 * Composição do preço de venda no Financeiro (releitura das Configurações). O markup é
 * custo ÷ (1 − soma dos percentuais), então, no preço, cada percentual é a sua fatia e o custo é o
 * resto. A ordem alterna as cores para vizinhas não se confundirem (verificador de paleta).
 */
interface ValoresDoFinanceiro {
  admin_expenses_percent?: number | string;
  taxes_percent?: number | string;
  commission_percent?: number | string;
  net_margin_percent?: number | string;
}

const n = (v: number | string | undefined) => Math.max(0, Number(v) || 0);

export function partesDoPreco(v: ValoresDoFinanceiro): ParteDoPreco[] {
  const percentuais = [
    { rotulo: 'Despesas adm.', valor: n(v.admin_expenses_percent), cor: 'hsl(var(--chart-3))' },
    { rotulo: 'Comissão', valor: n(v.commission_percent), cor: 'hsl(var(--chart-4))' },
    { rotulo: 'Impostos', valor: n(v.taxes_percent), cor: 'hsl(var(--chart-6))' },
    { rotulo: 'Margem líquida', valor: n(v.net_margin_percent), cor: 'hsl(var(--chart-1))' },
  ];
  const soma = percentuais.reduce((t, p) => t + p.valor, 0);
  return [{ rotulo: 'Custo', valor: Math.max(0, 100 - soma), cor: 'hsl(var(--chart-2))' }, ...percentuais];
}

export function percentualBr(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`;
}

/** "2026-09-17" → "17/09/2026". */
export function formatarData(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
