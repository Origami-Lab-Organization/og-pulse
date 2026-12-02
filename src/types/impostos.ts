/** Financeiro › Impostos (US-0072): alíquota dos orçamentos e o DAS de cada mês. */

export interface DasDoMes {
  id: string;
  /** Primeiro dia do mês de apuração (yyyy-MM-01). */
  apuracao: string;
  vencimento: string | null;
  valor: number | null;
  receitaBruta: number | null;
  /** Em %, ex.: 5.87. */
  aliquotaEfetiva: number;
  pdfPath: string | null;
}

/** O DAS que "Corrigir" altera: a linha (pelo `id`) e o PDF que ela já tem. */
export type DasOriginal = Pick<DasDoMes, 'id' | 'pdfPath'>;

/** O que o formulário de lançamento grava; textos como a pessoa digita. */
export interface LancamentoDoDas {
  /** yyyy-MM */
  apuracao: string;
  /** yyyy-MM-dd */
  vencimento: string;
  valor: string;
  receitaBruta: string;
  aliquota: string;
  usarNosOrcamentos: boolean;
}

/** O que a leitura do PDF conseguiu achar; o que faltar fica para a pessoa. */
export interface DadosLidosDoDas {
  apuracao?: string;
  vencimento?: string;
  valor?: string;
  receitaBruta?: string;
}

export interface AliquotaVigente {
  aliquota: number;
  desde: string;
  anterior: { aliquota: number; desde: string } | null;
}

export interface LancarDasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Lançamento existente, para corrigir; nulo lança um novo. */
  das: DasDoMes | null;
}

export interface AliquotaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  atual: number | null;
}

export interface CartaoDaAliquotaProps {
  podeEditar: boolean;
  onEditar: () => void;
}

export interface GuiasDoDasProps {
  podeEditar: boolean;
  onEditar: (das: DasDoMes) => void;
}

export interface ArquivoDoDasProps {
  arquivo: File | null;
  lendo: boolean;
  onArquivo: (arquivo: File | null) => void;
}

export interface CampoLidoProps {
  id: string;
  rotulo: string;
  lido: boolean;
  children: import('react').ReactNode;
}

export interface LinhaDoDasProps extends GuiasDoDasProps {
  das: DasDoMes;
}

export interface CamposDoLancamentoProps {
  lancamento: LancamentoDoDas;
  lidos: ReadonlySet<keyof DadosLidosDoDas>;
  onChange: (campo: keyof LancamentoDoDas, valor: string) => void;
}

export enum TipoDoArquivoDoDas {
  PDF = 'application/pdf',
}

export interface PontoDaCurva {
  mes: string;
  rotulo: string;
  aliquota: number;
  valor: number | null;
}

export interface DicaDaCurvaProps {
  active?: boolean;
  payload?: { payload: PontoDaCurva }[];
}

export interface PrimeiraAliquotaProps {
  podeEditar: boolean;
}
