import { SENIORITY_OPTIONS, type RoleRateDB, type RoleRateStatus } from '@/types/roleRate';
import type { LinhaDaGradeDePrecos } from '@/types/configuracaoTelas';

/**
 * A tabela de preços como grade (US-0069): uma linha por papel, uma coluna por senioridade.
 * O banco guarda uma linha por papel × senioridade (`role_rates`); aqui elas se juntam pelo nome.
 */
export const SENIORIDADES = SENIORITY_OPTIONS;

export function montarGradeDePrecos(rates: readonly RoleRateDB[], status: RoleRateStatus, busca = ''): LinhaDaGradeDePrecos[] {
  const termo = busca.trim().toLowerCase();
  const porPapel = new Map<string, LinhaDaGradeDePrecos>();
  for (const rate of rates) {
    if (rate.status !== status) continue;
    if (termo && !rate.role_name.toLowerCase().includes(termo)) continue;
    const linha = porPapel.get(rate.role_name) ?? { papel: rate.role_name, celulas: {} };
    linha.celulas[rate.seniority] = rate;
    porPapel.set(rate.role_name, linha);
  }
  return [...porPapel.values()].sort((a, b) => a.papel.localeCompare(b.papel, 'pt-BR'));
}

/**
 * "180,50", "1.180,50" ou "180.50" → número; vazio ou inválido → null. Com vírgula, o ponto é
 * milhar; sem vírgula, um ponto seguido de até duas casas é decimal (quem digita 180.50).
 */
export function lerValorHora(texto: string): number | null {
  const t = texto.trim();
  const limpo = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, '');
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function formatarValorHora(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
