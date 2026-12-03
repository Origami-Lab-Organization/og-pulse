import type { ProspectWithCompany } from '@/types/prospect';

/** O seletor do serviço da Oportunidade (US-0091): serviços ativos, "Linha › Serviço". */
export interface PropsDoSeletorDeServico {
  id: string;
  valor: string;
  onChange: (servicoId: string) => void;
  desativado?: boolean;
  /** Rótulo visível; sem ele, o seletor leva só o nome acessível "Serviço". */
  rotulo?: string;
}

/** A escolha do serviço ao levar a Oportunidade para "Oportunidade qualificada". */
export interface PropsDoQualificar {
  prospect: ProspectWithCompany | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
