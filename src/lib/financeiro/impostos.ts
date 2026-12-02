import type { DadosLidosDoDas, DasDoMes, LancamentoDoDas } from '@/types/impostos';

/**
 * Regras de Financeiro › Impostos (US-0072). Só Simples Nacional: o DAS do mês dá a alíquota
 * efetiva (valor ÷ receita bruta), que a pessoa também pode informar direto. Valores em reais
 * chegam como texto pt-BR ("11.549,23").
 */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "11.549,23", "R$ 11549,23" ou "11549.23" → 11549.23; vazio ou inválido → null. */
export function numeroDoTexto(texto: string): number | null {
  const limpo = texto.replace(/[R$\s%]/g, '');
  if (!limpo) return null;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const n = Number(normalizado);
  return Number.isFinite(n) ? n : null;
}

export function moeda(valor: number | null): string {
  if (valor === null) return '—';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function percentual(valor: number | null): string {
  if (valor === null) return '—';
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/** Alíquota efetiva em % com duas casas, truncada (ADR-0011); nula sem receita. */
export function aliquotaEfetiva(valor: number | null, receitaBruta: number | null): number | null {
  if (valor === null || !receitaBruta) return null;
  return Math.trunc((valor / receitaBruta) * 10000) / 100;
}

/** "2026-11-01" → "Novembro/2026". */
export function rotuloDaApuracao(apuracao: string): string {
  const [ano, mes] = apuracao.split('-').map(Number);
  const nome = MESES[mes - 1] ?? '';
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}/${ano}`;
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-11-01" → "nov/26", para o eixo do gráfico. */
export function mesCurto(apuracao: string): string {
  const [ano, mes] = apuracao.split('-');
  return `${MESES_CURTOS[Number(mes) - 1]}/${ano.slice(2)}`;
}

/** R$ 11.549 → "R$ 11,5 mil", para o eixo do gráfico. */
export function moedaCurta(valor: number): string {
  if (Math.abs(valor) < 1000) return `R$ ${Math.trunc(valor)}`;
  return `R$ ${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
}

/** "2026-12-01" → "01/12/2026". */
export function dataBr(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

function textoDoNumero(valor: number | null): string {
  return valor === null ? '' : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Anos do seletor: do primeiro DAS lançado até o atual, do mais recente para trás. */
export function anosDasGuias(primeiro: number | null, atual: number): number[] {
  const inicio = Math.min(primeiro ?? atual, atual);
  return Array.from({ length: atual - inicio + 1 }, (_, i) => atual - i);
}

/** Mês anterior ao de hoje (yyyy-MM): o DAS que costuma chegar agora. */
export function apuracaoPadrao(hoje: Date): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function lancamentoVazio(hoje: Date): LancamentoDoDas {
  return { apuracao: apuracaoPadrao(hoje), vencimento: '', valor: '', receitaBruta: '', aliquota: '', usarNosOrcamentos: true };
}

export function lancamentoDoDas(das: DasDoMes): LancamentoDoDas {
  return {
    apuracao: das.apuracao.slice(0, 7),
    vencimento: das.vencimento ?? '',
    valor: textoDoNumero(das.valor),
    receitaBruta: textoDoNumero(das.receitaBruta),
    aliquota: textoDoNumero(das.aliquotaEfetiva),
    usarNosOrcamentos: false,
  };
}

/**
 * Valor ou receita novos que dão para calcular a alíquota apagam a digitada: senão a alíquota
 * gravada, que abre preenchida em "Corrigir DAS", venceria o cálculo e iria errada aos orçamentos.
 */
function semAliquotaVencida(antes: LancamentoDoDas, depois: LancamentoDoDas): LancamentoDoDas {
  const mudou = antes.valor !== depois.valor || antes.receitaBruta !== depois.receitaBruta;
  const calcula = aliquotaEfetiva(numeroDoTexto(depois.valor), numeroDoTexto(depois.receitaBruta)) !== null;
  return mudou && calcula ? { ...depois, aliquota: '' } : depois;
}

/** O formulário com um campo digitado. */
export function comCampo(atual: LancamentoDoDas, campo: keyof LancamentoDoDas, valor: string): LancamentoDoDas {
  return semAliquotaVencida(atual, { ...atual, [campo]: valor });
}

/** Junta o que o PDF leu ao formulário, sem apagar o que a pessoa já digitou. */
export function comDadosLidos(atual: LancamentoDoDas, lidos: DadosLidosDoDas): LancamentoDoDas {
  return semAliquotaVencida(atual, {
    ...atual,
    apuracao: lidos.apuracao ?? atual.apuracao,
    vencimento: lidos.vencimento ?? atual.vencimento,
    valor: lidos.valor ?? atual.valor,
    receitaBruta: lidos.receitaBruta ?? atual.receitaBruta,
  });
}

/** Alíquota que vale no lançamento: a digitada, ou a calculada pelo valor e pela receita. */
export function aliquotaDoLancamento(l: LancamentoDoDas): number | null {
  return numeroDoTexto(l.aliquota) ?? aliquotaEfetiva(numeroDoTexto(l.valor), numeroDoTexto(l.receitaBruta));
}

export function lancamentoValido(l: LancamentoDoDas): boolean {
  const aliquota = aliquotaDoLancamento(l);
  return /^\d{4}-\d{2}$/.test(l.apuracao) && aliquota !== null && aliquota >= 0 && aliquota < 100;
}
