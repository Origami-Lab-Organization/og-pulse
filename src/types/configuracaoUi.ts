import type { ReactNode } from 'react';

/** Contratos dos blocos comuns das telas de Configurações (US-0069). */

export interface BarraDeSalvarProps {
  /** Só aparece com alteração não salva. */
  sujo: boolean;
  salvando?: boolean;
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
}

export interface CartaoDeConfiguracaoProps {
  titulo: string;
  /** À direita do título: contador, pílula, controle. */
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Sem padding no corpo: para tabela e lista que encostam na borda. */
  semRecuo?: boolean;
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
}

/** Um dado da própria pessoa em Minha conta; só aparece quando tem valor. */
export interface DadoDaPessoa {
  rotulo: string;
  valor: string;
}

export interface OpcaoDeTemaProps {
  rotulo: string;
  icone: import('lucide-react').LucideIcon;
  selecionado: boolean;
  onEscolher: () => void;
}

export interface AtalhoDaContaProps {
  icone: import('lucide-react').LucideIcon;
  rotulo: string;
  acao: string;
  onClick: () => void;
}

/** Cartão do topo da Minha conta: quem é a pessoa e os dados que existirem (US-0065, US-0066). */
export interface CartaoDaPessoaProps {
  nome: string;
  cargo: string | null | undefined;
  foto: string | undefined;
  superAdmin: boolean;
  dados: DadoDaPessoa[];
}
