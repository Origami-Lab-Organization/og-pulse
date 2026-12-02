import type { ContractType } from '@/types/employee';
import type { FormaDeReceita } from '@/types/serviceRevenueModel';

/** Configuração inicial da conta nova (US-0067). */

export enum PassoDaConfiguracaoInicial {
  EMPRESA = 'empresa',
  ALIQUOTA = 'aliquota',
  TIME = 'time',
  SERVICOS = 'servicos',
  RESUMO = 'resumo',
}

/** Um serviço gravado no passo "O que vocês vendem". */
export interface ServicoInicial {
  id: string;
  nome: string;
  formas: FormaDeReceita[];
}

export interface NovoServicoInicial {
  nome: string;
  formas: FormaDeReceita[];
}

/** O próprio cadastro no passo "Você no time". */
export interface MeuCadastroInicial {
  cargo: string;
  vinculo: ContractType;
  /** Valor mensal do vínculo: salário, pró-labore, contrato PJ ou bolsa. */
  valorMensal: number;
}

/** O que cada passo recebe do diálogo. */
export interface PassoInicialProps {
  /** Grava e avança. */
  onConcluir: () => void;
  onVoltar?: () => void;
  /** Avança sem gravar; ausente no passo da Empresa, que não pula. */
  onPular?: () => void;
}

export interface IndicadorDePassosProps {
  atual: PassoDaConfiguracaoInicial;
}

export interface RodapeDoPassoProps {
  onVoltar?: () => void;
  onPular?: () => void;
  onConfirmar: () => void;
  confirmar: string;
  podeConfirmar: boolean;
  confirmando: boolean;
}

export interface ResumoDaConfiguracaoProps {
  onIrParaOPulse: () => void;
  onTerminarNasConfiguracoes: () => void;
}

export interface ColunaDoResumoProps {
  titulo: string;
  itens: string[];
  pronto: boolean;
}

export interface CabecalhoDoResumoProps {
  estado: import('@/types/configuracao').EstadoDaConfiguracao | undefined;
}

export interface ConteudoDoPassoProps {
  passo: PassoDaConfiguracaoInicial;
  ir: (passo: PassoDaConfiguracaoInicial) => void;
  /** Fecha o diálogo e, com destino, navega até ele. */
  fechar: (destino?: string) => void;
}

export interface ConfiguracaoInicialDialogProps {
  open: boolean;
  onFechar: () => void;
}

export interface BotaoDeFormaProps {
  forma: FormaDeReceita;
  ligada: boolean;
  onAlternar: (forma: FormaDeReceita) => void;
}
