import { addMonths, format, parseISO } from 'date-fns';
import { truncateToCents } from '@/lib/formatters';
import type { AditivoDB, EntradaDoAditivo, FormularioDoAditivo, ParcelaDoAditivo, ProjetoDoAditivo } from '@/types/aditivo';
import { MAXIMO_DE_PARCELAS_NOVAS } from './aditivo.constants';

/**
 * Aditivo do orçamento (US-0064). Dentro do prazo, o valor (para mais ou para menos) se divide entre as
 * parcelas ainda não recebidas, no banco. Com mais prazo, entram parcelas novas, mensais depois da última,
 * do valor combinado no orçamento ou de outro; a tela sugere e o GP pode editar datas e valores.
 */

const ultimaParcela = (p: ProjetoDoAditivo) =>
  [...(p.installments ?? [])].sort((a, b) => a.installment_number - b.installment_number).at(-1);

/** O valor de cada parcela combinada no orçamento: total ÷ parcelas; sem elas, o da última parcela do projeto. */
export function valorDaParcelaCombinada(orcamento: { final_total: number; parcelas?: number | null } | null | undefined, projeto: ProjetoDoAditivo): number {
  if (orcamento?.parcelas && orcamento.parcelas > 0) return truncateToCents(orcamento.final_total / orcamento.parcelas);
  return Number(ultimaParcela(projeto)?.value ?? 0);
}

/** As parcelas novas sugeridas: mensais depois da última, do mesmo valor. */
export function parcelasSugeridas(projeto: ProjetoDoAditivo, quantidade: number, valor: number): ParcelaDoAditivo[] {
  const ultima = ultimaParcela(projeto)?.due_date;
  const base = ultima ? parseISO(ultima) : new Date();
  const n = Math.min(Math.max(0, Math.trunc(quantidade)), MAXIMO_DE_PARCELAS_NOVAS);
  return Array.from({ length: n }, (_, i) => ({ due_date: format(addMonths(base, i + 1), 'yyyy-MM-dd'), value: valor }));
}

/** O valor do aditivo: a soma das parcelas novas, ou o valor informado com o sentido. */
export function valorDoAditivo(f: FormularioDoAditivo): number {
  if (f.prazo === 'mais_prazo') return f.parcelas.reduce((soma, p) => soma + (p.value || 0), 0);
  return f.sentido === 'reduz' ? -f.valor : f.valor;
}

/** Margem do aditivo com os impostos e as despesas do orçamento; nula quando reduz. */
export function margemDoAditivo(valor: number, custo: number, impostosEDespesas: number): number | null {
  if (valor <= 0) return null;
  return ((valor - custo - valor * (impostosEDespesas / 100)) / valor) * 100;
}

export const FORMULARIO_VAZIO: FormularioDoAditivo = {
  prazo: 'dentro', sentido: 'aumenta', valor: 0, custo: 0, horas: '', quantidade: 1, parcelas: [], motivo: '',
};

/** Falta o motivo, o valor ou alguma data. */
export function aditivoIncompleto(f: FormularioDoAditivo): boolean {
  if (f.motivo.trim() === '' || valorDoAditivo(f) === 0) return true;
  return f.prazo === 'mais_prazo' && f.parcelas.some((p) => !p.due_date || p.value <= 0);
}

/** A entrada da função do banco. */
export const entradaDoAditivo = (projectId: string, f: FormularioDoAditivo): EntradaDoAditivo => ({
  projectId,
  valor: valorDoAditivo(f),
  custo: f.custo,
  horas: f.horas.trim() === '' ? null : Number(f.horas),
  parcelas: f.prazo === 'mais_prazo' ? f.parcelas : [],
  motivo: f.motivo.trim(),
});

/** Impostos + despesas administrativas do orçamento, em %. */
export const despesasDoOrcamento = (o: { taxes_percent?: number | null; admin_expenses_percent?: number | null } | null | undefined): number =>
  Number(o?.taxes_percent ?? 0) + Number(o?.admin_expenses_percent ?? 0);

const textoDasParcelas = (n: number) => (n === 1 ? '1 parcela nova' : `${n} parcelas novas`);

/** "30/11/2026 · 2 parcelas novas · 40 h", ou "· dentro do prazo". */
export function detalheDoAditivo(a: Pick<AditivoDB, 'registrado_em' | 'parcelas' | 'horas'>): string {
  const prazo = a.parcelas.length > 0 ? textoDasParcelas(a.parcelas.length) : 'dentro do prazo';
  const horas = a.horas ? ` · ${a.horas} h` : '';
  return `${format(parseISO(a.registrado_em), 'dd/MM/yyyy')} · ${prazo}${horas}`;
}

/** O GP registra aditivo no projeto que gere, com orçamento aceito e a capacidade. */
export const podeRegistrarAditivo = (podeGerir: boolean, budgetId: string | null, temCapacidade: boolean): boolean =>
  podeGerir && !!budgetId && temCapacidade;
