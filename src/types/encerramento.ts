import type { PortfolioDaLinha } from '@/lib/catalogo.constants';

/**
 * Encerramento do projeto com renovação e entregáveis (US-0043). Regras em `@/lib/encerramento`;
 * banco em 20261203110000, 20261203111000 e 20261203112000.
 */

/** A decisão de continuidade, gravada em `project_renovacoes.decisao`. */
export enum DecisaoDeRenovacao {
  RENOVACAO = 'renovacao',
  ENCERRA = 'encerra',
}

/** Os três entregáveis de encerramento, na ordem da tela (`project_entregaveis_encerramento.tipo`). */
export enum TipoDeEntregavel {
  RESULTADOS = 'resultados',
  VALUE_BOOK = 'value_book',
  CASE = 'case',
}

/** Onde ficou o arquivo do value book ou do case (ADR-0019). */
export enum OrigemDoArquivo {
  ONEDRIVE = 'onedrive',
  PULSE = 'pulse',
}

/** As quatro fases do cabeçalho do projeto (cenário 1). */
export enum FaseDoProjeto {
  PLANEJAMENTO = 'planning',
  ENTREGA_DE_VALOR = 'value_delivery',
  ENCERRAMENTO = 'closing',
  CONCLUIDO = 'completed',
}

/** A decisão que vale para o projeto (a desfeita pelo admin não aparece). */
export interface DecisaoDoProjeto {
  projectId: string;
  decisao: DecisaoDeRenovacao;
  prospectId: string | null;
  decididaEm: string;
  decididaPor: string | null;
}

/** Um entregável pronto. */
export interface EntregavelFeito {
  projectId: string;
  tipo: TipoDeEntregavel;
  feitoEm: string;
  feitoPor: string | null;
  arquivoNome: string | null;
  arquivoOrigem: OrigemDoArquivo | null;
  arquivoUrl: string | null;
  projectFileId: string | null;
}

/** Decisão e entregáveis de um projeto, como a Visão Geral e o sino do card leem. */
export interface EncerramentoDoProjeto {
  decisao: DecisaoDoProjeto | null;
  entregaveis: EntregavelFeito[];
}

/** O mínimo do projeto que as regras do encerramento leem. */
export interface ProjetoNoEncerramento {
  portfolio_stage?: string | null;
  /** A marca Cancelado (US-0095). */
  cancelled_at?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_continuous?: boolean | null;
  is_billable?: boolean | null;
  is_internal_product?: boolean | null;
  created_at?: string | null;
}

/**
 * O que o catálogo diz do projeto para o encerramento: o portfólio da linha (decide os entregáveis,
 * só linha Projetos) e o prazo da renovação em dias, ou nulo quando a renovação está desligada
 * (US-0098).
 */
export interface LinhaDoProjeto {
  portfolio: PortfolioDaLinha | null | undefined;
  prazoDaRenovacao: number | null;
}

/** Envio do arquivo do value book ou do case. */
export interface EnvioDeEntregavel {
  tipo: TipoDeEntregavel.VALUE_BOOK | TipoDeEntregavel.CASE;
  arquivo: File;
}

/** Registro do arquivo já enviado à pasta do projeto (RPC `registrar_entregavel_de_arquivo`). */
export interface RegistroDeEntregavel {
  projectId: string;
  tipo: TipoDeEntregavel.VALUE_BOOK | TipoDeEntregavel.CASE;
  nome: string;
  origem: OrigemDoArquivo;
  projectFileId?: string | null;
  driveId?: string | null;
  itemId?: string | null;
  url?: string | null;
}

/** Bloco "Este projeto vai ter continuidade?" da Visão Geral (cenários 2 a 6a). */
export interface BlocoDeRenovacaoProps {
  projectId: string;
  decisao: DecisaoDoProjeto | null;
  /** Nome de quem decidiu, já resolvido. */
  quemDecidiu: string | null;
  /** GP do projeto ou admin, com o projeto em andamento: vê as duas opções. */
  podeDecidir: boolean;
  /** Admin (`projeto:reabrir`), com o projeto ainda não concluído: vê "Desfazer decisão". */
  podeDesfazer: boolean;
}

/** "Entregáveis de encerramento · N de 3" (cenários 7 a 10). */
export interface EntregaveisDeEncerramentoProps {
  projectId: string;
  /** Prazo: uma semana depois da data de fim, `yyyy-MM-dd`. */
  prazo: string;
  entregaveis: EntregavelFeito[];
  /** Nome de cada pessoa que fez um entregável, pelo id. */
  nomeDe: (employeeId: string | null) => string | null;
  /** O projeto exige resultado-chave cadastrado e não tem nenhum (cenário 8a). */
  faltaResultadoChave: boolean;
  /** GP do projeto ou admin, com o projeto em andamento. */
  podeEditar: boolean;
  /** Abre a aba Objetivos. */
  onAbrirObjetivos?: () => void;
}

/** "Concluir projeto" e "Reabrir projeto" no cabeçalho do projeto (cenários 11, 12 e 14). */
export interface AcoesDeEncerramentoProps {
  projectId: string;
  projectName: string;
  startDate: string;
  /** Mostra "Concluir projeto": quem gere o projeto, com ele em andamento. */
  podeConcluir: boolean;
  /** O que falta para concluir; vazio = liberado. */
  faltam: string[];
  /** Mostra "Reabrir projeto": admin, com o projeto concluído. */
  podeReabrir: boolean;
}
