/** Administrador ativo que pode receber o papel de super-admin (US-0066). */
export interface CandidatoASuperAdmin {
  userId: string;
  nome: string;
  cargo: string | null;
}

export interface TransferirSuperAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface ListaDeCandidatosProps {
  carregando: boolean;
  candidatos: CandidatoASuperAdmin[];
  escolhido: string;
  onEscolher: (userId: string) => void;
}
