import type { Holiday, HolidayFormData } from './holiday';

/** Contratos do calendário de Feriados e folgas (US-0078). */

/** O que um dia é no calendário do ano; decide a cor, o nome acessível e as ações do dia. */
export enum TipoDoDia {
  NACIONAL = 'nacional',
  NACIONAL_TROCADO = 'nacional_trocado',
  AVULSO = 'avulso',
  DESLIGADO = 'desligado',
  FIM_DE_SEMANA = 'fim_de_semana',
  UTIL = 'util',
}

/** As ações que o clique num dia oferece. */
export enum AcaoDoDia {
  TROCAR_O_DIA = 'trocar_o_dia',
  DESLIGAR = 'desligar',
  LIGAR = 'ligar',
  CRIAR_FOLGA = 'criar_folga',
  CRIAR_FERIADO_DA_CIDADE = 'criar_feriado_da_cidade',
  EDITAR = 'editar',
  REMOVER = 'remover',
}

/** Um feriado ou folga que cai num dia do calendário, com o tipo dele. */
export interface RegistroDoDia {
  feriado: Holiday;
  tipo: TipoDoDia;
  /** "dd/MM" da data original do nacional com o dia trocado. */
  era: string | null;
}

export interface DiaDoCalendario {
  /** "yyyy-MM-dd". */
  iso: string;
  data: Date;
  /** O tipo que marca o dia (a cor): o do primeiro registro, ou fim de semana ou dia útil. */
  tipo: TipoDoDia;
  /**
   * Todos os feriados e folgas do dia, pela prioridade (o nacional ligado, o avulso, o desligado).
   * Cada um tem as próprias ações: um registro que divide a data com outro continua alcançável.
   */
  registros: RegistroDoDia[];
  hoje: boolean;
  /** Nome acessível completo: "quarta, 21 de abril de 2027, Tiradentes, feriado nacional". */
  rotulo: string;
}

/** As ações de um registro do dia; sem registro (`null`), as de criar no dia. */
export interface GrupoDeAcoesDoDia {
  registro: RegistroDoDia | null;
  acoes: AcaoDoDia[];
}

export interface MesDoCalendario {
  /** 0 = janeiro. */
  indice: number;
  nome: string;
  /** Semanas de domingo a sábado; `null` é a casa vazia antes do dia 1 ou depois do último. */
  semanas: (DiaDoCalendario | null)[][];
}

export interface TotaisDoAno {
  /** Feriados nacionais ligados no ano. */
  feriados: number;
  /** Folgas e feriados da cidade (os avulsos da conta) no ano. */
  folgas: number;
  diasUteis: number;
}

/** O formulário de criação aberto a partir de um dia: título pela ação e a data preenchida. */
export interface NovoAvulsoNoDia {
  titulo: string;
  valores: HolidayFormData;
}

export interface CalendarioDoAnoProps {
  ano: number;
  meses: MesDoCalendario[];
  /** `feriado` é o registro em que se age; `null` nas ações de criar no dia. */
  onAcao: (acao: AcaoDoDia, dia: DiaDoCalendario, feriado: Holiday | null) => void;
}

export interface DiaDoCalendarioProps {
  dia: DiaDoCalendario;
  focavel: boolean;
  aberto: boolean;
  onAbrir: (dia: DiaDoCalendario, botao: HTMLButtonElement) => void;
  onTecla: (dia: DiaDoCalendario, tecla: string) => boolean;
}

export interface MesDoCalendarioProps {
  ano: number;
  mes: MesDoCalendario;
  foco: string;
  aberto: string | null;
  onAbrir: DiaDoCalendarioProps['onAbrir'];
  onTecla: DiaDoCalendarioProps['onTecla'];
}

export interface AcoesDoDiaProps {
  dia: DiaDoCalendario;
  onAcao: (acao: AcaoDoDia, feriado: Holiday | null) => void;
}

export interface GrupoDeAcoesProps {
  grupo: GrupoDeAcoesDoDia;
  /** Com mais de um registro no dia, cada grupo mostra o nome e o selo do registro dele. */
  comCabecalho: boolean;
  onAcao: AcoesDoDiaProps['onAcao'];
}
