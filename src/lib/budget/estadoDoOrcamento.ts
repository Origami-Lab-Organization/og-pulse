import {
  ESTADO_DO_ORCAMENTO, ESTADO_LEGADO, ETAPAS_COM_ORCAMENTO, type EstadoDoOrcamento,
} from './estadoDoOrcamento.constants';

/**
 * Regras dos estados do orçamento (US-0058). Sem dependência de navegador: o MCP da Prospecção usa
 * o mesmo `orcamentoVigente`.
 */

/** O estado de hoje, lendo os de antes do de-para ("active" é Aceito; "proposal" é Enviado). */
export const estadoDoOrcamento = (status: string): EstadoDoOrcamento =>
  ESTADO_LEGADO[status] ?? (status as EstadoDoOrcamento);

/**
 * O orçamento que vale para a Oportunidade: o aceito, se houver; senão, o mais recente que não foi
 * recusado. A lista vem do mais novo para o mais antigo.
 */
export function orcamentoVigente<T extends { status: string }>(lista: readonly T[]): T | null {
  const aceito = lista.find((o) => estadoDoOrcamento(o.status) === ESTADO_DO_ORCAMENTO.ACEITO);
  return aceito ?? lista.find((o) => estadoDoOrcamento(o.status) !== ESTADO_DO_ORCAMENTO.RECUSADO) ?? null;
}

export const podeTerOrcamento = (etapa: string | null | undefined): boolean => !!etapa && ETAPAS_COM_ORCAMENTO.has(etapa);

/** "AAAA-MM-DD" daqui a `dias`, no fuso de Brasília. */
export function dataDaqui(dias: number, hoje: Date = new Date()): string {
  const base = new Date(hoje.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) + 'T12:00:00');
  base.setDate(base.getDate() + dias);
  return base.toISOString().slice(0, 10);
}

/** Só o Rascunho se edita no formulário; o modelo de serviço (template) sempre. */
export const podeEditarNoFormulario = (orcamento: { status: string; is_template?: boolean | null }): boolean =>
  !!orcamento.is_template || estadoDoOrcamento(orcamento.status) === ESTADO_DO_ORCAMENTO.RASCUNHO;
