import { addMonths, getDaysInMonth, parseISO, startOfMonth } from 'date-fns';
import type {
  AlocacaoNoMes,
  ComissaoDoProjeto,
  CorteDe,
  CorteDoCancelamento,
  CustoNoMesDoAno,
  FornecedorPorMes,
  MaterialPorMes,
  MesDoCalendario,
  ProjetoComCancelamento,
  ValorNoMesDoProjeto,
} from '@/types/projetoCancelado';

/**
 * Projeto cancelado nos números (US-0088, regra do Victor Couto, 02 e 03/12/2026).
 *
 * - O realizado até a data do cancelamento (`projects.cancelled_at`) conta: horas lançadas, custos
 *   lançados ou pagos, parcelas recebidas.
 * - O previsto que não aconteceu não conta: parcela não emitida (nem NF nem recebimento) sai da
 *   receita prevista e do saldo em aberto; custo planejado a partir do cancelamento sai. A NF emitida
 *   e não recebida continua no faturado, no a receber e nas atrasadas até ser recebida ou baixada:
 *   o cliente deve (Victor Couto, 03/12/2026). A parcela recebida conta no mês em que foi recebida,
 *   mesmo depois do cancelamento.
 * - Alocação: no mês do cancelamento conta a parte proporcional aos dias corridos até a data
 *   (80 h × 17/31 ≈ 44 h); nos meses seguintes, nada.
 *
 * O mesmo corte vive no banco em `fracao_do_mes_ate_o_cancelamento` e
 * `lancamento_conta_no_cancelado` (20261203140000).
 */

/**
 * NF emitida: emitida, enviada ou recebida. A data da NF (`invoice_date`) é a PREVISTA (é por ela
 * que sai o aviso "NF a emitir") e não prova emissão; `pending` e `overdue` são as não emitidas,
 * as mesmas que o sistema apaga ao regerar parcelas (`projectService`).
 */
const PARCELA_EMITIDA = new Set(['invoiced', 'sent', 'received']);

const DIA_EM_SAO_PAULO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

/**
 * O dia do cancelamento em São Paulo, como o banco (`lancamento_conta_no_cancelado`) e o MCP
 * (`diaDoCancelamento`): o fuso do navegador não muda o corte.
 */
export function diaDoCancelamento(cancelledAt: string): string {
  return DIA_EM_SAO_PAULO.format(new Date(cancelledAt));
}

/** O corte do projeto; `null` quando ele não tem a marca Cancelado (`cancelled_at`, US-0095). */
export function corteDoProjeto(projeto: Omit<ProjetoComCancelamento, 'id'>): CorteDoCancelamento | null {
  if (!projeto.cancelled_at) return null;
  return { data: diaDoCancelamento(projeto.cancelled_at) };
}

/** NF não emitida (nem emitida, nem enviada, nem recebida): do cancelado, deixou de ser recebida. */
export function parcelaNaoEmitida(parcela: ParcelaParaOCorte): boolean {
  return !PARCELA_EMITIDA.has(parcela.status ?? '');
}

/**
 * O valor que deixou de ser recebido do projeto cancelado (US-0095, regra da US-0088): a soma das
 * parcelas não emitidas. A NF emitida e não recebida não entra: o cliente ainda deve.
 */
export function valorQueDeixouDeSerRecebido(parcelas: readonly (ParcelaParaOCorte & { value: number | string })[]): number {
  return parcelas.filter(parcelaNaoEmitida).reduce((soma, p) => soma + Number(p.value), 0);
}

/** O corte de cada projeto da lista, pelo id. Projeto fora da lista não tem corte. */
export function cortesDosProjetos(projetos: readonly ProjetoComCancelamento[]): CorteDe {
  const mapa = new Map(projetos.map((p) => [p.id, corteDoProjeto(p)]));
  return (projectId) => mapa.get(projectId) ?? null;
}

/** Lançamento numa data: conta se foi até o dia do cancelamento. Sem data de corte, o realizado fica. */
export function lancamentoConta(corte: CorteDoCancelamento | null, data: string | null | undefined): boolean {
  if (!corte?.data || !data) return true;
  return data.slice(0, 10) <= corte.data;
}

function inicioDoMes({ ano, mes }: MesDoCalendario): string {
  return `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
}

/** Realizado guardado só por mês (sem dia): conta se o mês começou até o cancelamento. */
export function mesLancadoConta(corte: CorteDoCancelamento | null, mes: MesDoCalendario): boolean {
  return lancamentoConta(corte, inicioDoMes(mes));
}

/**
 * Quanto do planejado de um mês ainda conta: 1 antes do mês do cancelamento, os dias corridos até
 * ele sobre os dias do mês no próprio mês, 0 depois. Cancelado sem data: 0 (nada mais vai acontecer).
 */
export function fracaoDoPlanejado(corte: CorteDoCancelamento | null, mes: MesDoCalendario): number {
  if (!corte) return 1;
  if (!corte.data) return 0;
  const doMes = inicioDoMes(mes).slice(0, 7);
  const doCorte = corte.data.slice(0, 7);
  if (doMes < doCorte) return 1;
  if (doMes > doCorte) return 0;
  return Number(corte.data.slice(8, 10)) / getDaysInMonth(new Date(mes.ano, mes.mes, 1));
}

/** O que a parcela precisa trazer para saber se foi emitida. */
export interface ParcelaParaOCorte {
  status?: string | null;
  invoice_date?: string | null;
}

/**
 * Parcela de projeto cancelado só conta emitida (NF emitida, enviada ou recebida); a de projeto
 * não cancelado, sempre.
 */
export function parcelaConta(corte: CorteDoCancelamento | null, parcela: ParcelaParaOCorte): boolean {
  return !corte || PARCELA_EMITIDA.has(parcela.status ?? '');
}

/** O mês do calendário de um mês relativo do projeto (1 = mês do início). */
export function mesDoProjeto(inicio: string, monthNumber: number): MesDoCalendario {
  const data = addMonths(startOfMonth(parseISO(inicio)), monthNumber - 1);
  return { ano: data.getFullYear(), mes: data.getMonth() };
}

/** Só as parcelas que contam (ver `parcelaConta`). */
export function soParcelasQueContam<T extends ParcelaParaOCorte & { project_id: string }>(
  parcelas: readonly T[],
  corteDe: CorteDe,
): T[] {
  return parcelas.filter((p) => parcelaConta(corteDe(p.project_id), p));
}

/** Só o que foi lançado até o corte do projeto, pela data que `dataDe` devolve. */
export function soLancadoAteOCorte<T extends { project_id: string }>(
  linhas: readonly T[],
  corteDe: CorteDe,
  dataDe: (linha: T) => string | null | undefined,
): T[] {
  return linhas.filter((l) => lancamentoConta(corteDe(l.project_id), dataDe(l)));
}

/** Hora planejada por mês, reduzida à fração que conta (ver `fracaoDoPlanejado`). */
export function alocacaoAteOCorte<T extends AlocacaoNoMes>(linhas: readonly T[], corteDe: CorteDe): T[] {
  return linhas.map((l) => {
    const corte = corteDe(l.project_id);
    if (!corte) return l;
    const fracao = fracaoDoPlanejado(corte, { ano: Number(l.year), mes: Number(l.month) - 1 });
    return { ...l, planned_hours: Number(l.planned_hours ?? 0) * fracao };
  });
}

function realizadoPorMes<T extends ValorNoMesDoProjeto>(meses: T[] | undefined, corte: CorteDoCancelamento, inicio: string) {
  return meses?.filter((m) => mesLancadoConta(corte, mesDoProjeto(inicio, m.month_number)));
}

function planejadoPorMes<T extends ValorNoMesDoProjeto>(meses: T[] | undefined, corte: CorteDoCancelamento, inicio: string) {
  return meses?.map((m) => ({ ...m, value: Number(m.value ?? 0) * fracaoDoPlanejado(corte, mesDoProjeto(inicio, m.month_number)) }));
}

/** Fornecedor: realizado até o mês do cancelamento; saldo e plano cheio na fração do mês. */
export function fornecedoresAteOCorte<T extends FornecedorPorMes>(
  linhas: readonly T[],
  corteDe: CorteDe,
  inicioDe: (projectId: string) => string | null | undefined,
): T[] {
  return linhas.map((l) => {
    const corte = corteDe(l.project_id);
    const inicio = inicioDe(l.project_id);
    if (!corte || !inicio) return l;
    return {
      ...l,
      actuals: realizadoPorMes(l.actuals, corte, inicio),
      plannedMonths: planejadoPorMes(l.plannedMonths, corte, inicio),
      plannedMonthsFull: planejadoPorMes(l.plannedMonthsFull, corte, inicio),
    };
  });
}

function materialAteOCorte<T extends MaterialPorMes>(m: T, corte: CorteDoCancelamento, inicio: string): T | null {
  if (!m.month_number) return m;
  const mes = mesDoProjeto(inicio, m.month_number);
  if (m.is_realized) return mesLancadoConta(corte, mes) ? m : null;
  return { ...m, value: Number(m.value) * fracaoDoPlanejado(corte, mes) };
}

/** Material: realizado até o mês do cancelamento; previsto na fração do mês. */
export function materiaisAteOCorte<T extends MaterialPorMes>(
  linhas: readonly T[],
  corteDe: CorteDe,
  inicioDe: (projectId: string) => string | null | undefined,
): T[] {
  return linhas.flatMap((m) => {
    const corte = corteDe(m.project_id);
    const inicio = inicioDe(m.project_id);
    if (!corte || !inicio) return [m];
    const cortado = materialAteOCorte(m, corte, inicio);
    return cortado ? [cortado] : [];
  });
}

function vencimentoDa(comissao: ComissaoDoProjeto): string | null {
  const parcela = Array.isArray(comissao.installment) ? comissao.installment[0] : comissao.installment;
  return parcela?.due_date ?? null;
}

function comissaoAteOCorte<T extends ComissaoDoProjeto>(c: T, corte: CorteDoCancelamento): T | null {
  if (c.is_paid !== false) return lancamentoConta(corte, c.paid_date) ? c : null;
  const vencimento = vencimentoDa(c);
  if (!vencimento) return c;
  const data = parseISO(vencimento);
  const fracao = fracaoDoPlanejado(corte, { ano: data.getFullYear(), mes: data.getMonth() });
  return { ...c, planned_value: Number(c.planned_value ?? 0) * fracao };
}

/** Comissão: paga até o cancelamento; a prevista, na fração do mês do vencimento da parcela. */
export function comissoesAteOCorte<T extends ComissaoDoProjeto>(linhas: readonly T[], corteDe: CorteDe): T[] {
  return linhas.flatMap((c) => {
    const corte = corteDe(c.project_id);
    if (!corte) return [c];
    const cortado = comissaoAteOCorte(c, corte);
    return cortado ? [cortado] : [];
  });
}

/** Custo por categoria já no mês do ano: realizado até o mês do cancelamento. */
export function custosLancadosAteOCorte<T extends CustoNoMesDoAno>(linhas: readonly T[], corteDe: CorteDe, ano: number): T[] {
  return linhas.filter((c) => mesLancadoConta(corteDe(c.project_id), { ano, mes: c.monthIndex }));
}

/** Custo por categoria previsto no mês do ano, na fração que conta. */
export function custosPrevistosAteOCorte<T extends CustoNoMesDoAno>(linhas: readonly T[], corteDe: CorteDe, ano: number): T[] {
  return linhas.map((c) => {
    const corte = corteDe(c.project_id);
    return corte ? { ...c, value: c.value * fracaoDoPlanejado(corte, { ano, mes: c.monthIndex }) } : c;
  });
}

/** Projeto que ainda não começou não é marcado como cancelado (Victor Couto, 03/12/2026). */
export const MOTIVO_NAO_COMECOU = 'O projeto ainda não começou e não pode ser marcado como cancelado.';

/** Início depois de hoje: o projeto ainda não começou. */
export function aindaNaoComecou(inicio: string | null | undefined, hoje: string): boolean {
  return Boolean(inicio && inicio > hoje);
}

/** A data do cancelamento fica entre o início do projeto e hoje (cenário 5, como a de conclusão). Null = válida. */
export function erroDaDataDoCancelamento(data: string, inicio: string | null | undefined, hoje: string): string | null {
  if (!data) return 'Escolha a data do cancelamento.';
  if (data > hoje) return 'A data do cancelamento não pode ser futura.';
  if (inicio && data < inicio) return 'A data do cancelamento não pode ser anterior ao início do projeto.';
  return null;
}

/**
 * O instante gravado em `cancelled_at` para o dia escolhido: meio-dia UTC, que é o mesmo dia em
 * São Paulo (onde o banco lê a data) e em qualquer fuso do Brasil.
 */
export function momentoDoCancelamento(data: string): string {
  return `${data}T12:00:00.000Z`;
}
