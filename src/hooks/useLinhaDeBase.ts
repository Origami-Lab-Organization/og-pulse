import { useQuery } from '@tanstack/react-query';
import { useCatalogoDosProjetos } from '@/hooks/useCatalogoDosProjetos';
import { linhaDeBasePendente, semOrcamento } from '@/lib/linhaDeBase';
import { buscarLinhaDeBase, projetosComLinhaDeBase } from '@/services/linhaDeBaseService';
import type { ProjetoDaLinhaDeBase, SituacaoDaLinhaDeBase } from '@/types/linhaDeBase';

export const chaveDaLinhaDeBase = (projectId: string) => ['linha-de-base', projectId] as const;
export const CHAVE_DAS_LINHAS_DE_BASE = ['linhas-de-base'] as const;

/** A linha de base do projeto; só pede com `financeiro:ler` (a RLS devolveria vazio). */
export function useLinhaDeBase(projectId: string, ativo: boolean) {
  return useQuery({
    queryKey: chaveDaLinhaDeBase(projectId),
    queryFn: () => buscarLinhaDeBase(projectId),
    enabled: ativo && Boolean(projectId),
  });
}

/** Quais projetos do portfólio têm linha de base, para a pendência do sino. */
export function useProjetosComLinhaDeBase(projectIds: string[], ativo: boolean) {
  const ids = [...projectIds].sort();
  return useQuery({
    queryKey: [...CHAVE_DAS_LINHAS_DE_BASE, ids],
    queryFn: () => projetosComLinhaDeBase(ids),
    enabled: ativo && ids.length > 0,
    staleTime: 60 * 1000,
  });
}

/**
 * Sem orçamento, a linha de base e a pendência do projeto aberto. A marca vale para todos; a linha de
 * base e a pendência, só para quem lê o financeiro.
 */
export function useSituacaoDaLinhaDeBase(
  projeto: ProjetoDaLinhaDeBase & { service_line?: string | null },
  podeVerValores: boolean,
): SituacaoDaLinhaDeBase {
  const { linhaEServico, carregando: carregandoCatalogo } = useCatalogoDosProjetos();
  const portfolio = linhaEServico(projeto.service_line ?? null)?.linha?.portfolio;
  const sem = !carregandoCatalogo && semOrcamento(projeto, portfolio);
  const consulta = useLinhaDeBase(projeto.id, podeVerValores && sem);
  const linhaDeBase = consulta.data ?? null;
  const carregando = carregandoCatalogo || (sem && podeVerValores && consulta.isLoading);
  return {
    semOrcamento: sem,
    linhaDeBase,
    pendente: podeVerValores && !carregando && linhaDeBasePendente(projeto, portfolio, Boolean(linhaDeBase)),
    carregando,
  };
}
