import { useMemo } from 'react';
import { useFitDoCatalogo } from '@/hooks/useFitDoCatalogo';
import { useServiceLines } from '@/hooks/useServiceLines';
import { useServices } from '@/hooks/useServices';
import { companyFit } from '@/lib/prospecting/fit';
import {
  rotuloDoServicoDaOportunidade,
  servicoSugerido,
  servicosParaEscolher,
} from '@/lib/prospecting/servicoDaOportunidade';
import type { ProspectWithCompany } from '@/types/prospect';

/** Os serviços que a Oportunidade pode escolher (US-0091); o atual fica, mesmo desativado. */
export function useServicosParaEscolher(atual: string | null = null) {
  const { data: services = [] } = useServices();
  const { data: lines = [] } = useServiceLines();
  return useMemo(() => servicosParaEscolher(services, lines, atual), [services, lines, atual]);
}

/** O serviço de maior fit da empresa da Oportunidade, que já vem escolhido ao qualificar. */
export function useServicoSugerido(prospect: ProspectWithCompany | null): string {
  const { projetar } = useFitDoCatalogo();
  const empresa = prospect?.company;
  return empresa ? servicoSugerido(projetar(companyFit(empresa, empresa.fomento ?? null))) : '';
}

/** "Linha › Serviço" do serviço da Oportunidade. */
export function useRotuloDoServico(servicoId: string | null | undefined): string | null {
  const { data: services = [] } = useServices();
  const { data: lines = [] } = useServiceLines();
  return rotuloDoServicoDaOportunidade(servicoId, services, lines);
}
