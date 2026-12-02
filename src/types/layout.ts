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
  /** A barra é a primeira linha da tela: as ações da página vêm à direita dela, depois do total. */
  comAcoesDaPagina?: boolean;
  className?: string;
}

/**
 * Onde as ações da página (`AcoesDaPagina`) aparecem (Victor, 02/12/2026): o encaixe que a tela põe
 * na sua primeira linha ou, se a tela não tiver encaixe, a linha de reserva do `AppLayout`.
 */
export enum LugarDasAcoes {
  ENCAIXE = 'encaixe',
  RESERVA = 'reserva',
}

export interface EncaixeDasAcoesProps {
  className?: string;
}

export interface LugarDasAcoesProps extends EncaixeDasAcoesProps {
  lugar: LugarDasAcoes;
}

/** O que o provedor das ações conta às telas: o alvo da vez e como cada lugar se registra. */
export interface AlvoDasAcoesContexto {
  /** O primeiro encaixe da tela, na ordem do documento, ou a reserva. */
  ativo: HTMLElement | null;
  /** Registra um lugar; devolve a função que o tira. */
  registrar: (lugar: LugarDasAcoes, elemento: HTMLElement) => () => void;
}

/** O intervalo de anos que um `SeletorDeAno` deixa escolher, dos dois lados inclusive. */
export interface IntervaloDeAnos {
  min: number;
  max: number;
}

/** O primeiro e o último ano em que a tela tem dado; `null` quando não há nenhum. */
export interface AnosComDado {
  primeiro: number | null;
  ultimo: number | null;
}

/**
 * A regra única do seletor de ano (US-0081, Victor, 02/12/2026), igual em todas as telas: do
 * primeiro ano com dado (ou do atual) até o atual + 3, ou até o último ano com dado, se for depois.
 */
export interface ParametrosDoIntervalo {
  primeiroComDado: number | null | undefined;
  ultimoComDado?: number | null;
  atual: number;
}

/** O seletor de ano único do sistema (US-0081): um Select com o ano, que abre a lista dos anos. */
export interface SeletorDeAnoProps {
  valor: number;
  onChange: (ano: number) => void;
  min: number;
  max: number;
  /** Nome acessível da lista ("Ano", "Ano das metas"). */
  rotuloAcessivel: string;
  desativado?: boolean;
  className?: string;
}
