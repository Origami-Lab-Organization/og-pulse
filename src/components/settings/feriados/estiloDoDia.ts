import { TipoDoDia } from '@/types/feriadosCalendario';

/**
 * Cores do calendário de Feriados e folgas (US-0078), só com tokens do tema: nacional cheio na cor
 * da marca; dia trocado claro e tracejado; avulso (folga ou feriado da cidade) em azul claro;
 * desligado riscado e neutro; fim de semana apagado.
 */
export const CLASSE_DO_TIPO: Record<TipoDoDia, string> = {
  [TipoDoDia.NACIONAL]: 'bg-primary font-semibold text-primary-foreground hover:bg-primary-hover',
  [TipoDoDia.NACIONAL_TROCADO]: 'bg-success-subtle font-semibold text-success-emphasis outline-dashed outline-2 -outline-offset-2 outline-primary',
  [TipoDoDia.AVULSO]: 'bg-info-subtle font-semibold text-info-emphasis',
  [TipoDoDia.DESLIGADO]: 'bg-muted text-muted-foreground line-through',
  [TipoDoDia.FIM_DE_SEMANA]: 'text-muted-foreground hover:bg-muted',
  [TipoDoDia.UTIL]: 'text-foreground hover:bg-muted',
};

export const CLASSE_DO_DIA =
  'flex h-7 w-full items-center justify-center rounded-md font-mono text-xs tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';

/** Hoje: contorno. */
export const CLASSE_DE_HOJE = 'ring-2 ring-inset ring-foreground';

/** O dia com as ações abertas. */
export const CLASSE_DO_ABERTO = 'ring-2 ring-ring ring-offset-2 ring-offset-card';

/** A legenda: os quatro tipos com cor própria (fim de semana e hoje se leem sozinhos). */
export const LEGENDA: { tipo: TipoDoDia; rotulo: string }[] = [
  { tipo: TipoDoDia.NACIONAL, rotulo: 'Feriado nacional' },
  { tipo: TipoDoDia.NACIONAL_TROCADO, rotulo: 'Feriado com o dia trocado' },
  { tipo: TipoDoDia.AVULSO, rotulo: 'Folga ou feriado da cidade' },
  { tipo: TipoDoDia.DESLIGADO, rotulo: 'Desligado' },
];

/** Cabeçalho das colunas, de domingo a sábado. */
export const COLUNAS_DA_SEMANA: { letra: string; nome: string }[] = [
  { letra: 'D', nome: 'domingo' },
  { letra: 'S', nome: 'segunda' },
  { letra: 'T', nome: 'terça' },
  { letra: 'Q', nome: 'quarta' },
  { letra: 'Q', nome: 'quinta' },
  { letra: 'S', nome: 'sexta' },
  { letra: 'S', nome: 'sábado' },
];

/** O selo do feriado nas ações do dia, como o selo da Lista. */
export const CLASSE_DO_SELO: Record<TipoDoDia, string> = {
  [TipoDoDia.NACIONAL]: 'bg-success-subtle text-success-emphasis hover:bg-success-subtle',
  [TipoDoDia.NACIONAL_TROCADO]: 'bg-success-subtle text-success-emphasis hover:bg-success-subtle',
  [TipoDoDia.AVULSO]: 'bg-info-subtle text-info-emphasis hover:bg-info-subtle',
  [TipoDoDia.DESLIGADO]: 'bg-muted text-muted-foreground hover:bg-muted',
  [TipoDoDia.FIM_DE_SEMANA]: 'bg-muted text-muted-foreground hover:bg-muted',
  [TipoDoDia.UTIL]: 'bg-muted text-muted-foreground hover:bg-muted',
};
