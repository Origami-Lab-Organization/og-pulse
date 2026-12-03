/** As ações de um custo no livro de custos do projeto. */
export interface PropsDoMenuDoCusto {
  /** Planejado em mês aberto: pagar, cancelar e editar. */
  editavel: boolean;
  /** Veio do orçamento aceito no Ganho (US-0093): o planejado muda só por aditivo. */
  herdado: boolean;
  onPagar: () => void;
  onCancelar: () => void;
  onEditar: () => void;
  onExcluir: () => void;
}

/** O editar da comissão do projeto. */
export interface PropsDoEditarComissao {
  comissao: { herdada_do_orcamento?: boolean };
  onEditar: () => void;
}

/** Uma célula da edição da parcela: o campo (children) ou o texto. */
export interface PropsDoCampoOuTexto {
  editavel: boolean;
  texto: string;
  className?: string;
  children: import('react').ReactNode;
}

/** Peças pequenas que aparecem ou não. */
export interface PropsDoVisivel {
  visivel: boolean;
}

export interface PropsDoBotaoDoCnpj extends PropsDoVisivel {
  pendente: boolean;
  onClick: () => void;
}
