import type { ProspectStage } from '@/types/prospect';

/**
 * Oportunidade de quem já é cliente, já qualificada (US-0101): nasce em "Oportunidade qualificada"
 * com Budget e Timing confirmados; Authority e Need vêm do relacionamento.
 */

/** A relação de cliente da empresa (a da carteira, ADR-0056), lida pela função `cliente_da_empresa`. */
export interface ClienteDaEmpresa {
  relacao: 'cliente_ativo' | 'ja_foi_cliente';
  projetoId: string | null;
  projetoNome: string | null;
  /** O serviço do projeto mais recente: a sugestão do formulário. */
  servicoId: string | null;
  /** A fonte de Authority e Need ("Cliente ativo, projeto Portal"). */
  fonte: string;
}

/** Uma letra confirmada: o que sabemos e de onde veio. */
export interface EvidenciaConfirmada {
  texto: string;
  fonte: string;
}

export interface FormularioDaQualificada {
  servicoId: string;
  ownerId: string;
  nome: string;
  budget: EvidenciaConfirmada;
  timing: EvidenciaConfirmada;
}

/** Por onde a Oportunidade nasce: a página da empresa cliente ou o projeto (extensão). */
export enum TipoDaPorta {
  EMPRESA = 'empresa',
  PROJETO = 'projeto',
}

export type PortaDaQualificada =
  | { tipo: TipoDaPorta.EMPRESA; companyId: string }
  | { tipo: TipoDaPorta.PROJETO; projectId: string };

export interface PedidoDaQualificada {
  porta: PortaDaQualificada;
  formulario: FormularioDaQualificada;
}

/** O que já vem preenchido: o serviço sugerido, o responsável e, no projeto, o nome da extensão. */
export interface InicialDaQualificada {
  servicoId: string;
  ownerId: string;
  nome: string;
}

export interface PropsDaOportunidadeQualificada {
  porta: PortaDaQualificada;
  /** A empresa (ou o projeto) no subtítulo do diálogo. */
  titulo: string;
  inicial: InicialDaQualificada;
  aberta: boolean;
  onAbertaChange: (aberta: boolean) => void;
}

/** Uma Oportunidade de extensão aberta, na lista do projeto. */
export interface ExtensaoDoProjeto {
  id: string;
  stage: ProspectStage;
  title: string | null;
  service_id: string | null;
  owner_id: string | null;
}

/** O projeto que pode abrir extensão: de cliente, faturável, fora de produto, em andamento. */
export interface ProjetoDaExtensao {
  client_id: string | null;
  is_billable?: boolean | null;
  is_internal_product?: boolean | null;
  portfolio_stage?: string | null;
  cancelled_at?: string | null;
}

export interface PropsDaNovaOportunidadeDoProjeto {
  projeto: ProjetoDaExtensao & { id: string; name: string; manager_id: string; service_line: string | null };
  podeGerir: boolean;
}

export interface PropsDasExtensoesDoProjeto {
  projectId: string;
}

/** "Nova Oportunidade" do cliente: "Do zero" (a Qualificação) e "Já qualificada" (decisões 2 e 5). */
export interface PropsDaNovaOportunidadeDoCliente {
  /** Sem "Do zero" quando a empresa já tem Oportunidade em andamento: a Qualificação recusaria. */
  onDoZero?: () => void;
  onQualificada: () => void;
  /** Ao lado de outra ação principal, o botão fica em contorno. */
  secundaria?: boolean;
}
