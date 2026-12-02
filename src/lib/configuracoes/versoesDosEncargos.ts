import { formatarData } from '@/lib/configuracoes/composicaoDoPreco';
import { SituacaoDaVersao, type LinhaDaVersaoDeEncargos } from '@/types/configuracaoTelas';

/** A semente da conta e as versões anteriores à US-0070 valem desde o início. */
export const VIGENCIA_DESDE_O_INICIO = '1900-01-01';

export function rotuloDaVigencia(data: string): string {
  return data === VIGENCIA_DESDE_O_INICIO ? 'Desde o início' : formatarData(data);
}

function situacao(data: string, vigente: string | undefined, hoje: string): SituacaoDaVersao {
  if (data > hoje) return SituacaoDaVersao.AGENDADA;
  return data === vigente ? SituacaoDaVersao.VIGENTE : SituacaoDaVersao.ANTERIOR;
}

/**
 * A lista de versões dos encargos (US-0070): a da alteração não salva ("Ao salvar"), as agendadas,
 * a vigente hoje e as anteriores, da mais recente para a mais antiga.
 */
export function linhasDasVersoes(vigencias: string[], aSalvar: string | null, hoje: string): LinhaDaVersaoDeEncargos[] {
  const vigente = vigencias.find((d) => d <= hoje);
  const datas = aSalvar && !vigencias.includes(aSalvar) ? [...vigencias, aSalvar] : vigencias;
  return [...datas]
    .sort((a, b) => b.localeCompare(a))
    .map((d) => ({ effectiveFrom: d, situacao: d === aSalvar ? SituacaoDaVersao.AO_SALVAR : situacao(d, vigente, hoje) }));
}
