import type { ReactNode } from 'react';

/** Contratos do padrão de busca, filtros e toggles das listas (Victor, 02/12/2026). */

export interface CampoDeBuscaProps {
  valor: string;
  onChange: (valor: string) => void;
  /** Nome acessível do campo. Obrigatório: o placeholder some ao digitar e não é rótulo. */
  rotuloAcessivel: string;
  /** Curto, só o que se busca ("Buscar papel"). */
  placeholder?: string;
  maxLength?: number;
  className?: string;
}

export interface BarraDaListaProps {
  /** O `CampoDeBusca`, sempre o primeiro da barra. */
  busca?: ReactNode;
  /** Filtros e toggles, depois da busca, na ordem em que vierem. */
  children?: ReactNode;
  /** Total de itens, encostado à direita. */
  total?: ReactNode;
  /** Nome do grupo para leitor de tela. */
  rotuloAcessivel?: string;
  className?: string;
}
