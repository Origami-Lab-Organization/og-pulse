export interface PropsDoAlertaDeMargem {
  abaixo: boolean;
  margem: number;
  minimo: number;
  isAdmin: boolean;
  confirmado: boolean;
  onConfirmado: (v: boolean) => void;
  /** US-0063: as comissões passam do máximo da configuração. */
  comissaoAcima?: boolean;
  maximoDeComissao?: number;
}
