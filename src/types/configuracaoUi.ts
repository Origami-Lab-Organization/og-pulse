import type { ReactNode } from 'react';

/** Contratos dos blocos comuns das telas de Configurações (US-0069). */

export interface BarraDeSalvarProps {
  /** Há alteração não salva: ativa o Salvar e mostra Descartar. O Salvar fica sempre visível. */
  sujo: boolean;
  salvando?: boolean;
  /** Alteração que ainda não pode ser salva (ex.: obrigatório vazio): Salvar fica desativado. */
  bloqueado?: boolean;
  onSalvar: () => void;
  onDescartar: () => void;
  /** Campo de vigência ao lado do salvar (ADR-0036), quando a tela grava versão. */
  vigencia?: ReactNode;
  rotuloSalvar?: string;
}

export interface BotaoNovoProps {
  rotulo: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface OpcaoSegmentada {
  valor: string;
  rotulo: string;
}

export interface ControleSegmentadoProps {
  valor: string;
  opcoes: OpcaoSegmentada[];
  onChange: (valor: string) => void;
  rotuloAcessivel: string;
  disabled?: boolean;
  /** Na `BarraDaLista`: a mesma altura (`h-9`) da busca e dos filtros. */
  naBarraDaLista?: boolean;
}

export interface CartaoDeConfiguracaoProps {
  titulo: string;
  /** À direita do título: contador, pílula, controle. */
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Sem padding no corpo: para tabela e lista que encostam na borda. */
  semRecuo?: boolean;
  /** O cartão abre a tela: as ações da página vêm à direita do título, depois do `extra`. */
  comAcoesDaPagina?: boolean;
}

export interface LinhaVaziaProps {
  colunas: number;
  texto: string;
}

export interface LinhaDeAjusteProps {
  rotulo: string;
  children: ReactNode;
  /** Rótulo esmaecido quando o ajuste está desligado. */
  desligado?: boolean;
  /** Item dentro do ajuste de cima (o serviço dentro da linha, US-0098). */
  recuado?: boolean;
}

/** Uma linha de "Dados da conta" em Minha conta; só aparece quando tem valor (US-0065, US-0066). */
export interface LinhaDeDadoProps {
  rotulo: string;
  children: ReactNode;
}

/** Uma linha de "Ações" em Minha conta: a linha inteira é o botão. */
export interface LinhaDeAcaoProps {
  icone: import('lucide-react').LucideIcon;
  rotulo: string;
  onClick: () => void;
}

/** Topo da Minha conta: quem é a pessoa (US-0065, US-0066). */
export interface CartaoDaPessoaProps {
  nome: string;
  cargo: string | null | undefined;
  foto: string | undefined;
  superAdmin: boolean;
}

/**
 * Uma parte de uma tela com um Salvar só (Financeiro, 02/12/2026): cada parte diz se tem
 * alteração e sabe gravar e descartar a si mesma. `salvar` rejeita quando falha, e a parte continua
 * com a alteração na tela.
 */
export interface ParteDoSalvarJunto {
  sujo: boolean;
  bloqueado?: boolean;
  salvar: () => Promise<void>;
  descartar: () => void;
}

export interface EstadoDaParteDoSalvarJunto {
  sujo: boolean;
  bloqueado: boolean;
}

/** O Salvar da tela: soma das partes. */
export interface SalvarJuntoAgregado {
  sujo: boolean;
  bloqueado: boolean;
  salvando: boolean;
  salvar: () => Promise<void>;
  descartar: () => void;
}

export interface SalvarJuntoContexto extends SalvarJuntoAgregado {
  registrar: (id: string, parte: { current: ParteDoSalvarJunto }) => () => void;
  marcar: (id: string, estado: EstadoDaParteDoSalvarJunto) => void;
}
