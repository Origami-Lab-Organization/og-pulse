/** Excluir ou arquivar projeto (US-0085): o motivo do arquivamento e como a tela o mostra. */

/** Valor gravado em `projects.cancellation_reason` ao arquivar. */
export enum MotivoDoArquivamento {
  Cliente = 'client_cancellation',
  Escopo = 'scope_change',
  Orcamento = 'budget_constraint',
  Estrategia = 'strategic_decision',
  Outro = 'other',
}

export const ROTULO_DO_MOTIVO: Record<MotivoDoArquivamento, string> = {
  [MotivoDoArquivamento.Cliente]: 'Cancelamento pelo cliente',
  [MotivoDoArquivamento.Escopo]: 'Mudança de escopo',
  [MotivoDoArquivamento.Orcamento]: 'Restrição orçamentária',
  [MotivoDoArquivamento.Estrategia]: 'Decisão estratégica',
  [MotivoDoArquivamento.Outro]: 'Outro',
};

/** Rótulo do motivo gravado; motivo que não está na lista aparece como foi gravado. */
export function rotuloDoMotivo(motivo: string): string {
  return ROTULO_DO_MOTIVO[motivo as MotivoDoArquivamento] ?? motivo;
}
