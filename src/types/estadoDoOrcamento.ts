/** Contratos dos estados do orçamento (US-0058). */

/** O que as ações do orçamento precisam saber dele. */
export interface OrcamentoComEstado {
  id: string;
  status: string;
  versao?: number | null;
  valid_until?: string | null;
  margin_override_pending?: boolean | null;
  is_template?: boolean | null;
  /** A Oportunidade do orçamento: "Aceito" abre o Ganho dela (US-0092). */
  prospect_id?: string | null;
  /** O motivo da Perda que recusou o orçamento (US-0092), da lista dos motivos de Perda. */
  motivo_da_recusa?: string | null;
}

export interface PropsDaEtiquetaDoEstado {
  status: string;
  /** Só no Enviado: "vence 15/12". */
  validade?: string | null;
  className?: string;
}

export interface PropsDasAcoesDoOrcamento {
  orcamento: OrcamentoComEstado;
}

export interface PropsDaJanelaDeValidade {
  aberto: boolean;
  titulo: string;
  /** AAAA-MM-DD que o campo já traz. */
  inicial: string;
  pendente: boolean;
  onFechar: () => void;
  onConfirmar: (validade: string) => void;
}

/** Linha, serviço, modelo de receita e validade do orçamento (US-0058). */
export interface DadosComerciaisDoOrcamento {
  /** Só na tela: filtra os serviços; o orçamento guarda o serviço, e a linha vem dele. */
  linhaId: string;
  serviceId: string;
  revenueModelId: string;
  /** AAAA-MM-DD; vazio = vale a validade padrão ao enviar. */
  validUntil: string;
  /** Escopo fixo (US-0059): número de parcelas iguais, como texto do campo. */
  parcelas: string;
}

export interface PropsDosDadosComerciais {
  dados: DadosComerciaisDoOrcamento;
  mudar: (parte: Partial<DadosComerciaisDoOrcamento>) => void;
  /** Orçamento de Oportunidade (US-0091): a linha e o serviço são os da Oportunidade e não trocam. */
  servicoTravado?: boolean;
  /** O serviço da Oportunidade, que o orçamento novo já traz escolhido. */
  servicoDaOportunidade?: string | null;
}

export interface PropsDasParcelas {
  /** O formulário do orçamento: as parcelas só existem no escopo fixo. */
  formulario: string;
  parcelas: string;
  total: number;
  mudar: (parte: { parcelas: string }) => void;
}
