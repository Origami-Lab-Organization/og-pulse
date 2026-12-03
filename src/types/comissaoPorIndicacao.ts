import type { AoBaterOTeto, CargoDaHora } from '@/types/cobrancaPorHora';
import type { ComissaoPaga } from '@/types/custosDoOrcamento';

/** Os dados da comissão por indicação no orçamento (US-0062). */
export interface DadosDaIndicacao {
  empresaAtendidaId: string | null;
  valorDoPleito: number;
  percentualDoParceiro: number;
  percentualDaOrigami: number;
}

export interface PropsDaComissaoPorIndicacao {
  dados: DadosDaIndicacao;
  onDados: (dados: DadosDaIndicacao) => void;
  /** A Oportunidade do parceiro: a empresa dela é quem paga. */
  oportunidadeId: string | null;
}

/** Os campos do orçamento gravado que o detalhe da indicação lê. */
export interface OrcamentoDaIndicacao {
  billing_type?: string | null;
  prospect_id?: string | null;
  empresa_atendida_id?: string | null;
  valor_do_pleito?: number | null;
  percentual_do_parceiro?: number | null;
  percentual_da_origami?: number | null;
}

export interface PropsDaIndicacaoNoDetalhe {
  orcamento: OrcamentoDaIndicacao;
}

/** O que decide se o orçamento pode ser salvo. */
export interface SalvarDoOrcamento {
  abaixo: boolean;
  isAdmin: boolean;
  confirmado: boolean;
  formulario: string;
  cargos: readonly CargoDaHora[];
  aoBater: AoBaterOTeto | null;
  indicacao: DadosDaIndicacao;
  /** US-0063: as comissões pagas da composição. */
  comissoes: readonly ComissaoPaga[];
}
