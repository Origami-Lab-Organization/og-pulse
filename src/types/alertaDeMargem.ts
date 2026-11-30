export interface PropsDoAlertaDeMargem {
  abaixo: boolean;
  margem: number;
  minimo: number;
  isAdmin: boolean;
  confirmado: boolean;
  onConfirmado: (v: boolean) => void;
}
