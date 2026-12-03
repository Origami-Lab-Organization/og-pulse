import type { ComponentType, ReactNode } from 'react';

/** Contratos das peças do padrão de botões (Victor, 02/12/2026). Regra: `.harness/patterns/botoes.md`. */

/**
 * A confirmação única do sistema: título em pergunta ("Excluir “X”?"), corpo curto opcional e
 * rodapé com o botão de sair → botão com o verbo explícito, à direita. O de sair é "Cancelar", ou
 * "Voltar" quando a própria ação cancela algo (`rotuloParaSair`). Nunca verde, nunca `confirm()`.
 */
export interface ConfirmarAcaoProps {
  /** Em pergunta: "Excluir “Licença de software”?". */
  titulo: ReactNode;
  /** Corpo curto, opcional: o que acontece depois. */
  descricao?: ReactNode;
  /** O verbo da ação: "Excluir", "Remover", "Cancelar solicitação". */
  rotuloConfirmar: string;
  /** Padrão `true`: botão vermelho. `false` só para confirmações não destrutivas ("Reabrir mês"). */
  perigo?: boolean;
  /** Pode ser assíncrona: o diálogo fica aberto e o botão carregando até ela terminar; se falhar, não fecha. */
  onConfirmar: () => void | Promise<unknown>;
  /** Força o estado de carregando (ex.: mutação de fora já em andamento). */
  carregando?: boolean;
  /** Trava o botão de confirmar (ex.: motivo obrigatório ainda vazio). */
  confirmarDesativado?: boolean;
  /**
   * Por que o verbo está travado, quando a pessoa não tem como destravar ali (ex.: "O projeto ainda
   * não começou…"). Aparece numa dica (Tooltip) ao passar o mouse ou focar o botão, não solta na tela.
   */
  motivoDesativado?: string;
  /** Forma controlada: quem abre e fecha é a tela. */
  aberto?: boolean;
  onAbertoChange?: (aberto: boolean) => void;
  /** Forma com gatilho: o elemento que abre a confirmação (vai como `asChild`). */
  gatilho?: ReactNode;
  /** Campos extras entre o corpo e o rodapé (ex.: motivo da recusa). */
  children?: ReactNode;
}

/** O verbo da confirmação, com a dica do motivo quando travado. */
export interface BotaoDeConfirmarProps {
  rotulo: string;
  perigo: boolean;
  carregando: boolean;
  desativado?: boolean;
  motivoDesativado?: string;
  onClick: () => void;
}

export type IconeDoMenu = ComponentType<{ className?: string }>;

export interface ItemDoMenuDaLinha {
  rotulo: string;
  icone?: IconeDoMenu;
  onSelecionar: () => void;
  desativado?: boolean;
}

/** O item perigo vem por último, depois de um separador, em vermelho. Com `confirmacao`, abre o `ConfirmarAcao`. */
export interface ItemPerigoDoMenuDaLinha {
  rotulo: string;
  icone?: IconeDoMenu;
  desativado?: boolean;
  /** Sem confirmação (raro): a ação roda direto. */
  onSelecionar?: () => void;
  confirmacao?: Omit<ConfirmarAcaoProps, 'aberto' | 'onAbertoChange' | 'gatilho'>;
}

/** O ⋯ das linhas: sempre visível, com nome acessível ("Mais ações de {nome}") e o Excluir por último. */
export interface MenuDaLinhaProps {
  rotuloAcessivel: string;
  itens?: ItemDoMenuDaLinha[];
  perigo?: ItemPerigoDoMenuDaLinha;
  className?: string;
}

/** Uma ação que espera a confirmação: o que `useConfirmarAcao().pedir` recebe. */
export type AcaoAConfirmar = Omit<ConfirmarAcaoProps, 'aberto' | 'onAbertoChange' | 'gatilho'>;
