/** Aditivo do orçamento, registrado pelo GP no projeto (US-0064). */
export type StatusDoAditivo = 'aguardando_admin' | 'aplicado' | 'recusado';
export type PrazoDoAditivo = 'dentro' | 'mais_prazo';
export type SentidoDoAditivo = 'aumenta' | 'reduz';

export interface ParcelaDoAditivo {
  due_date: string;
  value: number;
}

export interface AditivoDB {
  id: string;
  tenant_id: string;
  project_id: string;
  budget_id: string | null;
  valor: number;
  custo: number;
  horas: number | null;
  parcelas: ParcelaDoAditivo[];
  motivo: string;
  margem_percent: number | null;
  margem_minima_percent: number | null;
  fora_da_regra: boolean;
  status: StatusDoAditivo;
  comercial_id: string | null;
  gp_id: string | null;
  registrado_por: string | null;
  registrado_em: string;
  decidido_por: string | null;
  decidido_em: string | null;
  aplicado_em: string | null;
  motivo_da_recusa: string | null;
}

export interface EntradaDoAditivo {
  projectId: string;
  valor: number;
  custo: number;
  horas: number | null;
  parcelas: ParcelaDoAditivo[];
  motivo: string;
}

/** O formulário do aditivo na tela. */
export interface FormularioDoAditivo {
  prazo: PrazoDoAditivo;
  sentido: SentidoDoAditivo;
  valor: number;
  custo: number;
  horas: string;
  quantidade: number;
  parcelas: ParcelaDoAditivo[];
  motivo: string;
}

export interface VendaDeExpansao {
  employee_id: string;
  papel: 'comercial' | 'gp';
  aditivos: number;
  valor: number;
}

export interface ProjetoDoAditivo {
  id: string;
  budget_id: string | null;
  installments?: Array<{ due_date: string; value: number; installment_number: number }>;
}

export interface PropsDosAditivosDoProjeto {
  project: ProjetoDoAditivo;
  podeGerir: boolean;
}

export interface PropsDoRegistrarAditivo {
  project: ProjetoDoAditivo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface PropsDoAditivo {
  aditivo: AditivoDB;
  podeDecidir: boolean;
}
