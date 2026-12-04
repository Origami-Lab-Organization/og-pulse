import type { FaseDoProjeto } from '@/types/encerramento';

/**
 * O mínimo do projeto que a situação lê (US-0095): a fase, a marca Cancelado (`cancelled_at`) e,
 * para o Encerramento pela data, o fim e o contínuo.
 */
export interface ProjetoNaSituacao {
  portfolio_stage?: string | null;
  cancelled_at?: string | null;
  end_date?: string | null;
  is_continuous?: boolean | null;
}

/** A situação do projeto: uma das quatro fases, mais a marca Cancelado quando houver. */
export interface SituacaoDoProjeto {
  fase: FaseDoProjeto;
  cancelado: boolean;
}

/** O que a consulta do PostgREST precisa ter para filtrar pela regra (`neq` e `is`). */
export interface ConsultaFiltravel {
  neq(coluna: string, valor: string): ConsultaFiltravel;
  is(coluna: string, valor: null): ConsultaFiltravel;
}

/** "Desfazer cancelamento" (US-0095, só o admin): para onde o projeto volta é a fase guardada. */
export interface DesfazerCancelamentoProps {
  projectId: string;
  projectName: string;
  fase: FaseDoProjeto;
}
