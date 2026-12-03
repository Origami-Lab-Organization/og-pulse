import { useEffect, useState } from 'react';
import { useGestoresDeProjeto, useParcelasDoGanho } from '@/hooks/useGanhoComProjeto';
import { datasSugeridas, decisoesIniciais, projetoPronto } from '@/lib/prospecting/ganhoComProjeto';
import type { DecisoesDoProjeto, EstadoDoProjetoDoGanho, GestorDeProjeto, ParcelaDoGanho } from '@/types/ganhoComProjeto';

/**
 * O projeto que o Ganho cria (US-0093): o GP, as datas das parcelas do orçamento aceito e o CNPJ
 * de faturamento, que já vem com o da matriz. Reabre do zero a cada vez que o diálogo abre.
 */
type Leitura<T> = { data?: T; isLoading: boolean; isSuccess: boolean; error: unknown };

/** O que veio do banco: as parcelas, os GPs, se ainda carrega e o erro de qualquer um. */
function leituraDoProjeto(gestores: Leitura<GestorDeProjeto[]>, parcelas: Leitura<ParcelaDoGanho[]>) {
  return {
    parcelas: parcelas.data ?? [],
    gestores: gestores.data ?? [],
    carregando: gestores.isLoading || parcelas.isLoading,
    erro: gestores.error ?? parcelas.error ?? null,
  };
}

export function useProjetoDoGanho(ativo: boolean, budgetId: string | null, cnpjDaEmpresa: string | null | undefined): EstadoDoProjetoDoGanho {
  const gestores = useGestoresDeProjeto(ativo);
  const parcelas = useParcelasDoGanho(ativo ? budgetId : null);
  const [decisoes, setDecisoes] = useState<DecisoesDoProjeto>(() => decisoesIniciais(cnpjDaEmpresa));
  const leitura = leituraDoProjeto(gestores, parcelas);

  useEffect(() => {
    if (ativo) setDecisoes(decisoesIniciais(cnpjDaEmpresa));
  }, [ativo, budgetId, cnpjDaEmpresa]);

  useEffect(() => {
    if (parcelas.data) setDecisoes((d) => ({ ...d, datas: datasSugeridas(parcelas.data) }));
  }, [parcelas.data]);

  return {
    ...leitura,
    decisoes,
    mudar: (parte) => setDecisoes((d) => ({ ...d, ...parte })),
    pronto: parcelas.isSuccess && projetoPronto(decisoes, leitura.parcelas),
  };
}
