/** Regras de texto do padrão de botões (`.harness/patterns/botoes.md`). */

/**
 * Sair sem efeito: "Cancelar"; "Voltar" quando a própria ação cancela algo ("Cancelar custo",
 * "Marcar como cancelado"), para os dois botões não dizerem a mesma coisa (Victor Couto, 03/12/2026).
 */
export function rotuloParaSair(rotuloConfirmar: string): string {
  return /cancel/i.test(rotuloConfirmar) ? 'Voltar' : 'Cancelar';
}
