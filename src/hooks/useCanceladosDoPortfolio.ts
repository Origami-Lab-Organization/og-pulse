import { useCallback, useMemo } from 'react';
import type { PortfolioProject } from '@/hooks/usePortfolioProjects';
import { useCatalogoDosProjetos } from '@/hooks/useCatalogoDosProjetos';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { canceladosDoAno, linhaDoCancelado } from '@/lib/canceladosDoPortfolio';
import type { LinhaDoCancelado } from '@/types/canceladosDoPortfolio';

/**
 * As linhas da aba "Cancelados" (US-0095) no ano: a linha e o serviço pelo catálogo, quem cancelou
 * pelo diretório de pessoas (que todo leitor de projetos lê, sem remuneração, PUL-162).
 */
export function useCanceladosDoPortfolio(cancelados: PortfolioProject[], ano: number): { linhas: LinhaDoCancelado[]; carregando: boolean } {
  const { linhaEServico, carregando: carregandoCatalogo } = useCatalogoDosProjetos();
  const { byId, isLoading: carregandoPessoas } = useEmployeeDirectoryMap();
  const nomeDe = useCallback((id: string | null | undefined) => (id ? byId.get(id)?.nome ?? null : null), [byId]);
  const linhas = useMemo(
    () => canceladosDoAno(cancelados, ano).map((p) => linhaDoCancelado(p, { linhaEServico, nomeDe })),
    [cancelados, ano, linhaEServico, nomeDe],
  );
  return { linhas, carregando: carregandoCatalogo || carregandoPessoas };
}
