/**
 * A aba "Cancelados" do Portfólio (US-0095, cenário 4): os projetos com a marca Cancelado no ano
 * escolhido, pela data do cancelamento.
 */
import type { ServicoDoProjeto } from '@/lib/catalogo';

/** Uma linha da aba, já resolvida (cliente, linha, serviço, quem cancelou e o motivo). */
export interface LinhaDoCancelado {
  id: string;
  projeto: string;
  cliente: string;
  linha: string | null;
  servico: string | null;
  /** O dia do cancelamento (`yyyy-MM-dd`, em São Paulo). */
  data: string;
  quemCancelou: string | null;
  motivo: string | null;
  /** Parcelas não emitidas; `null` para quem não lê o financeiro (a consulta nem traz as parcelas). */
  valorQueDeixouDeSerRecebido: number | null;
}

/** Como resolver o que a linha mostra: o catálogo e o diretório de pessoas. */
export interface ResolvedoresDoCancelado {
  linhaEServico: (serviceLine: string | null) => ServicoDoProjeto | null;
  nomeDe: (employeeId: string | null | undefined) => string | null;
}

export interface PortfolioCanceladosProps {
  linhas: LinhaDoCancelado[];
  /** Valor que deixou de ser recebido e o total: só com `financeiro:ler`. */
  mostraValores: boolean;
  hideValues: boolean;
  isLoading: boolean;
}
