import { supabase } from '@/integrations/supabase/client';
import { cnpjParaEnviar } from '@/lib/prospecting/ganhoComProjeto';
import type {
  DecisoesDoProjeto,
  EntradaDoGanhoComProjeto,
  EntradaDoProjetoDoGanho,
  GestorDeProjeto,
  ParcelaDoGanho,
} from '@/types/ganhoComProjeto';

// As RPCs da US-0093 ainda não estão nos tipos gerados.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (nome: string, args: Record<string, unknown>) => supabase.rpc(nome as any, args as any);

/** As parcelas do orçamento com as datas sugeridas; por hora ou sem parcela fixa, nenhuma. */
export async function parcelasDoGanho(budgetId: string): Promise<ParcelaDoGanho[]> {
  const { data, error } = await rpc('parcelas_do_ganho', { p_budget_id: budgetId });
  if (error) throw error;
  return ((data ?? []) as unknown as ParcelaDoGanho[]).map((p) => ({ ...p, valor: Number(p.valor) }));
}

/** Quem pode ser o GP: pessoas ativas do tenant que gerem projetos. */
export async function gestoresDeProjeto(tenantId: string): Promise<GestorDeProjeto[]> {
  const { data, error } = await rpc('gestores_de_projeto', { p_tenant_id: tenantId });
  if (error) throw error;
  return (data ?? []) as unknown as GestorDeProjeto[];
}

const argumentosDoProjeto = (prospectId: string, d: DecisoesDoProjeto) => ({
  p_prospect_id: prospectId,
  p_gp_id: d.gpId,
  p_parcelas: d.datas.map(({ vencimento, emissao }) => ({ vencimento, emissao })),
  p_cnpj: cnpjParaEnviar(d.cnpj),
  p_cnpj_confirmado: d.cnpjConfirmado,
});

/**
 * O Ganho novo e o projeto em Planejamento numa transação só: aceita o orçamento, marca o Ganho e
 * cria o projeto com tudo herdado. Qualquer recusa desfaz tudo. Devolve o id do projeto.
 */
export async function registrarGanhoComProjeto(e: EntradaDoGanhoComProjeto): Promise<string> {
  const { data, error } = await rpc('registrar_ganho_com_projeto', {
    ...argumentosDoProjeto(e.prospectId, e),
    p_won_on: e.wonOn,
    p_budget_id: e.budgetId,
    p_service_id: e.serviceId,
  });
  if (error) throw error;
  return data as unknown as string;
}

/** O projeto do Ganho com orçamento aceito que ficou sem projeto. */
export async function criarProjetoDoGanho(e: EntradaDoProjetoDoGanho): Promise<string> {
  const { data, error } = await rpc('criar_projeto_do_ganho', argumentosDoProjeto(e.prospectId, e));
  if (error) throw error;
  return data as unknown as string;
}

/** O CNPJ de faturamento do projeto, confirmado por quem informa. */
export async function informarCnpjDeFaturamento(projectId: string, cnpj: string): Promise<void> {
  const { error } = await rpc('informar_cnpj_de_faturamento', { p_project_id: projectId, p_cnpj: cnpjParaEnviar(cnpj) });
  if (error) throw error;
}
