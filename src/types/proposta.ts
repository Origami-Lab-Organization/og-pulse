import type { ProspectWithCompany } from '@/types/prospect';
import type { ProspectBudgetLite } from '@/types/prospectDeal';

/** Contratos da Proposta e do Ganho pelo orçamento (US-0092, 03/12/2026). */

/** O que a regra da Proposta precisa saber de cada orçamento da Oportunidade. */
export interface OrcamentoDaProposta {
  id?: string;
  status: string;
  enviado_em?: string | null;
  /** Como a versão anterior terminou (sent, rejected, expired), na versão nova em Rascunho. */
  estado_da_versao_anterior?: string | null;
}

/** Como a Oportunidade entra em Proposta: move, confirma o envio do Rascunho, ou o banco recusa. */
export type EntradaEmProposta<T> =
  | { tipo: 'mover' }
  | { tipo: 'confirmar_envio'; rascunho: T }
  | { tipo: 'sem_orcamento' };

/** O aviso da Oportunidade em Proposta sem orçamento Enviado nem Aceito. */
export type AvisoDaProposta = 'vencido' | 'recusado' | 'rascunho';

export interface ProspectWonDialogProps {
  prospect: ProspectWithCompany | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** O orçamento já escolhido: o "Aceito" da página do orçamento abre o Ganho com ele. */
  orcamentoId?: string | null;
}

/** A escolha do orçamento aceito e as condições dele, no Ganho novo. */
export interface PropsDaEscolhaDoGanho {
  opcoes: ProspectBudgetLite[];
  escolhido: string | null;
  onEscolher: (id: string) => void;
}

export interface PropsDasCondicoesDoOrcamento {
  orcamento: ProspectBudgetLite;
}

export interface PropsDaLinhaDasCondicoes {
  termo: string;
  /** Sem valor, a linha não aparece. */
  valor: string | null;
}

export interface PropsDoAvisoDaProposta {
  prospect: ProspectWithCompany;
  somenteLeitura: boolean;
  onDescartar: () => void;
}

export interface PropsDaEtiquetaDoAviso {
  aviso: AvisoDaProposta;
  className?: string;
}

/** A versão nova do orçamento que terminou, ou abrir a que já está em Rascunho. */
export interface PropsDoCaminhoDoOrcamento {
  orcamento: ProspectBudgetLite;
}

export interface PropsDoAvisoNoCard {
  aviso?: AvisoDaProposta | null;
}

/** O "Aceito" da página do orçamento: travado, com o motivo na dica, fora de Proposta (US-0092). */
export interface PropsDoItemAceito {
  trava: string | null;
  onSelect: () => void;
}
