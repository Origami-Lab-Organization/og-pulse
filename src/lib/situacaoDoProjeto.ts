import { faseDoProjeto } from '@/lib/encerramento';
import { FASES_DO_PROJETO } from '@/lib/encerramento.constants';
import { ROTULO_DO_CANCELADO, estaCancelado } from '@/lib/projetoEmAndamento';
import type { FaseDoProjeto } from '@/types/encerramento';
import type { ProjetoNaSituacao, SituacaoDoProjeto } from '@/types/situacaoDoProjeto';

/**
 * A situação do projeto (US-0095): a fase manda — Planejamento, Entrega de Valor, Encerramento (pela
 * data de fim, como no quadro) ou Concluído —, mais a marca Cancelado quando houver. Toda tela e o
 * chat dizem a situação por aqui; o status antigo não aparece mais.
 */

export { ROTULO_DO_CANCELADO };

/** A fase (a mesma coluna do quadro) e a marca. `hoje` em `yyyy-MM-dd`. */
export function situacaoDoProjeto(projeto: ProjetoNaSituacao, hoje: string): SituacaoDoProjeto {
  return { fase: faseDoProjeto(projeto, hoje), cancelado: estaCancelado(projeto) };
}

/** O nome da fase, como no cabeçalho do projeto. */
export function rotuloDaFase(fase: FaseDoProjeto): string {
  return FASES_DO_PROJETO.find((item) => item.fase === fase)?.rotulo ?? '';
}

/** A situação numa palavra: "Cancelado" quando há a marca; senão, a fase. */
export function rotuloDaSituacao(projeto: ProjetoNaSituacao, hoje: string): string {
  const { fase, cancelado } = situacaoDoProjeto(projeto, hoje);
  return cancelado ? ROTULO_DO_CANCELADO : rotuloDaFase(fase);
}
