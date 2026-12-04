/**
 * A situação do projeto no chat (US-0095), a mesma do app (`src/lib/projetoEmAndamento.ts` e
 * `src/lib/situacaoDoProjeto.ts`) e do banco (`projeto_em_andamento`): a fase manda, e Cancelado é
 * uma marca (`cancelled_at`) que guarda a fase. Em andamento = nem Concluído nem Cancelado. Não existe
 * pausado. O MCP é um pacote à parte e não importa o app: o teste `situacao-do-projeto.mcp` confere
 * que as duas cópias dizem o mesmo.
 */

export interface ProjetoNaSituacao {
  portfolio_stage: string | null;
  cancelled_at: string | null;
  end_date?: string | null;
  is_continuous?: boolean | null;
}

/** O projeto entra em Encerramento nos últimos 20 dias corridos antes da data de fim (US-0035). */
const JANELA_DO_ENCERRAMENTO = 20;
const DIA_EM_MS = 86_400_000;

export const ROTULO_DO_CANCELADO = 'Cancelado';

/** A marca Cancelado. */
export const estaCancelado = (p: Pick<ProjetoNaSituacao, 'cancelled_at'>): boolean => Boolean(p.cancelled_at);

/** Em andamento: nem Concluído nem Cancelado. */
export const emAndamento = (p: Pick<ProjetoNaSituacao, 'portfolio_stage' | 'cancelled_at'>): boolean =>
  !estaCancelado(p) && p.portfolio_stage !== 'completed';

/** Hoje (`yyyy-MM-dd`) em São Paulo. */
export const hojeEmSaoPaulo = (agora: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

function naJanelaDoEncerramento(p: ProjetoNaSituacao, hoje: string): boolean {
  if (p.is_continuous || !p.end_date) return false;
  const limite = new Date(Date.parse(`${hoje}T12:00:00Z`) + JANELA_DO_ENCERRAMENTO * DIA_EM_MS).toISOString().slice(0, 10);
  return limite >= p.end_date;
}

/** A fase como a coluna do quadro: Encerramento pela data de fim e pelas duas fases antigas. */
export function rotuloDaFase(p: ProjetoNaSituacao, hoje: string): string {
  switch (p.portfolio_stage) {
    case 'completed':
      return 'Concluído';
    case 'results_presentation':
    case 'learning_case':
      return 'Encerramento';
    case 'value_delivery':
      return naJanelaDoEncerramento(p, hoje) ? 'Encerramento' : 'Entrega de Valor';
    default:
      return 'Planejamento';
  }
}

/** A situação numa palavra: "Cancelado" quando há a marca; senão, a fase. */
export function rotuloDaSituacao(p: ProjetoNaSituacao, hoje: string): string {
  return estaCancelado(p) ? ROTULO_DO_CANCELADO : rotuloDaFase(p, hoje);
}

/**
 * O filtro do chat pela situação (contração da US-0095): as mesmas cinco palavras da tela. Aceita só
 * estas (as fases gravadas antigas não entram), e "cancelado" é a marca, em qualquer fase.
 */
export const SITUACOES_DO_FILTRO = {
  planejamento: 'Planejamento',
  entrega_de_valor: 'Entrega de Valor',
  encerramento: 'Encerramento',
  concluido: 'Concluído',
  cancelado: ROTULO_DO_CANCELADO,
} as const;

export type SituacaoDoFiltro = keyof typeof SITUACOES_DO_FILTRO;

/** As fases gravadas que podem dar cada situação (a consulta pré-filtra; a data de fim decide o resto). */
export const FASES_DA_SITUACAO: Readonly<Record<Exclude<SituacaoDoFiltro, 'cancelado'>, readonly string[]>> = {
  planejamento: ['planning'],
  entrega_de_valor: ['value_delivery'],
  encerramento: ['value_delivery', 'results_presentation', 'learning_case'],
  concluido: ['completed'],
};

/** O projeto está na situação pedida, pela mesma palavra que o chat mostra. */
export const naSituacao = (p: ProjetoNaSituacao, situacao: SituacaoDoFiltro, hoje: string): boolean =>
  rotuloDaSituacao(p, hoje) === SITUACOES_DO_FILTRO[situacao];
