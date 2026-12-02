/** Recálculo do custo das pessoas quando os encargos ganham uma versão (US-0070). */

/** O que o recálculo precisa do cadastro, para versões antigas sem o campo. */
export interface PessoaParaRecalculo {
  id: string;
  tipo_contratacao: string;
  bolsa_auxilio: number | string | null;
  valor_contrato_pj: number | string | null;
  dividendos: number | string | null;
}

/** Custo de uma versão do funcionário com os encargos novos (payload da RPC). */
export interface CustoDaVersao {
  versao_id: string;
  total_monthly_cost_estimated: number;
  encargos: number;
  fgts: number;
  inss_empresa: number;
  decimo_terceiro: number;
  ferias: number;
}

export interface ResultadoDoRecalculo {
  recalculadas: number;
  falhas: number;
}
