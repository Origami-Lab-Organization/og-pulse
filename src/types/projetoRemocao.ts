/**
 * Excluir ou arquivar projeto (US-0085). Projeto com lançamento (hora, custo pago, parcela faturada
 * ou recebida) não se exclui: arquiva. A regra é do banco (`projeto_tem_lancamento` e o gatilho
 * `trg_projects_guarda_exclusao`, 20261203100000); a tela só escolhe o diálogo.
 */

import type { MotivoDoArquivamento } from '@/lib/projetoRemocao.constants';

/** O que o diálogo precisa saber antes de oferecer a ação. */
export interface ChecagemDeRemocao {
  /** Hora, custo pago ou parcela faturada/recebida: só arquiva. */
  temLancamento: boolean;
  /** OKR, marco concluído, stakeholder ou comissão paga: exclui com justificativa. */
  temAtividade: boolean;
}

export interface ProjectRemoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  /** Início do projeto (`yyyy-MM-dd`): a data do cancelamento não pode ser anterior a ele. */
  startDate: string;
  /** Pode devolver a promessa: a confirmação fica aberta e carregando até ela terminar. */
  onDelete: () => void | Promise<unknown>;
  /**
   * Idem. `reason` é um `MotivoDoArquivamento`; `notes` pode vir vazio; `cancelledAt` é o dia em que
   * o cliente cancelou (`yyyy-MM-dd`, US-0088).
   */
  onArchive: (reason: MotivoDoArquivamento, notes: string, cancelledAt: string) => void | Promise<unknown>;
  isProcessing?: boolean;
}

/** O diálogo de "Marcar como cancelado": o mesmo contrato, sem o que só a exclusão usa. */
export type MarcarComoCanceladoProps = Omit<ProjectRemoveDialogProps, 'projectId' | 'onDelete'>;

export interface CamposDoArquivamentoProps {
  /** Dia do cancelamento (`yyyy-MM-dd`), entre `inicio` e `hoje`. */
  data: string;
  onData: (data: string) => void;
  inicio: string;
  hoje: string;
  /** Mensagem do que está errado na data; null = válida. */
  erroDaData: string | null;
  motivo: MotivoDoArquivamento | '';
  onMotivo: (motivo: MotivoDoArquivamento) => void;
  observacao: string;
  onObservacao: (texto: string) => void;
}

export interface CampoDaJustificativaProps {
  valor: string;
  onChange: (texto: string) => void;
}
