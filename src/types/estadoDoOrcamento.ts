/** Contratos dos estados do orçamento (US-0058). */

/** O que as ações do orçamento precisam saber dele. */
export interface OrcamentoComEstado {
  id: string;
  status: string;
  versao?: number | null;
  valid_until?: string | null;
  margin_override_pending?: boolean | null;
  is_template?: boolean | null;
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

/** Serviço, modelo de receita, chance e validade do orçamento (US-0058). */
export interface DadosComerciaisDoOrcamento {
  serviceId: string;
  revenueModelId: string;
  /** Texto do campo; vazio = sem chance informada. */
  chancePercent: string;
  /** AAAA-MM-DD; vazio = vale a validade padrão ao enviar. */
  validUntil: string;
}

export interface PropsDosDadosComerciais {
  dados: DadosComerciaisDoOrcamento;
  mudar: (parte: Partial<DadosComerciaisDoOrcamento>) => void;
}
