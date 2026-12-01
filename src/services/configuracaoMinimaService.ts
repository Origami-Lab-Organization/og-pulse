import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { ContagensDeConfiguracao } from '@/types/configuracao';
import { CAMPOS_OBRIGATORIOS_DA_EMPRESA, camposQueFaltam } from '@/lib/configuracoes/empresa';
import { regimeTributarioService } from '@/services/regimeTributarioService';
import { impostosService } from '@/services/impostosService';
import { empresaService } from '@/services/empresaService';

/**
 * As contagens da Visão geral das Configurações (US-0065, ADR-0058).
 *
 * Todas com `head: true`: o PostgREST responde só o total, nenhuma linha vem. É o que garante
 * que preço, percentual e custo não saem do banco para dizer "está configurado". A RLS de cada
 * tabela continua valendo; o filtro por `tenant_id` só evita contar outra empresa num usuário
 * com mais de uma.
 *
 * `db` sem o genérico do schema pelo mesmo motivo de `ownerGuideService.ts` (TS2589).
 */

const db = supabase as unknown as SupabaseClient;

interface CountResult {
  count: number | null;
  error: { message: string } | null;
}

/** Falha visível, nunca zero em silêncio: zero mandaria o admin refazer o que já fez. */
function countOf(label: string) {
  return (result: CountResult): number => {
    // harness-ok: front React sem HttpException; a falha sobe para o TanStack Query, que mostra
    // o estado de erro. Mesmo padrão de ownerGuideService.ts.
    if (result.error) throw new Error(`Não foi possível contar ${label}: ${result.error.message}`);
    return result.count ?? 0;
  };
}

function hojeIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function contar(tabela: string, tenantId: string, label: string) {
  return db.from(tabela).select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId).then(countOf(label));
}

/**
 * Empresa e cadastro (US-0066) não são contagens: leem campos de texto da conta e da própria
 * pessoa. Nenhum valor financeiro: o valor mensal vira só "preenchido ou não".
 */
export async function fetchContagensDeConfiguracao(
  tenantId: string,
  ano: number,
  userId: string,
): Promise<ContagensDeConfiguracao> {
  const empresaP = empresaService.buscar(tenantId);
  const cadastroP = empresaService.buscarMeuCadastro(tenantId, userId);
  const perfisP = contar('tenant_roles', tenantId, 'os perfis');
  const excecoesP = contar('user_capability_overrides', tenantId, 'as exceções');
  const regimeP = regimeTributarioService.buscar(tenantId);
  const servicosP = db
    .from('services')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .not('cost_center_id', 'is', null)
    .then(countOf('os serviços'));
  const servicosTodosP = contar('services', tenantId, 'os serviços cadastrados');
  const precosTodosP = db
    .from('role_rates')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .then(countOf('os papéis da tabela de preços'));
  const precosP = db
    .from('role_rates')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .gt('hourly_rate', 0)
    .then(countOf('a tabela de preços'));
  // Versão com margem líquida: a alíquota de impostos sozinha (US-0072) também cria versão, com o
  // resto zerado, e não conta como Financeiro configurado.
  const financeiroP = db
    .from('financial_settings')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .lte('effective_from', hojeIso())
    .gt('net_margin_percent', 0)
    .then(countOf('o financeiro'));
  const impostosP = impostosService.aliquotaVigente(tenantId, hojeIso()).then((v) => (v?.aliquota ?? 0) > 0);
  const centrosP = db
    .from('cost_centers')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .then(countOf('os centros de custo'));
  // Fixo vale todo ano; móvel e pontual valem no ano de referência.
  const feriadosP = db
    .from('company_holidays')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .or(`holiday_type.eq.fixed,reference_year.eq.${ano}`)
    .then(countOf('os feriados'));
  const atividadesP = db
    .from('activity_types')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .then(countOf('as atividades'));
  const contaAzulP = db
    .from('conta_azul_connections')
    .select('tenant_id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('status', 'ativa')
    .then(countOf('a conexão do Conta Azul'));

  return {
    perfis: await perfisP,
    excecoes: await excecoesP,
    servicosCompletos: await servicosP,
    servicosCadastrados: await servicosTodosP,
    precosComValor: await precosP,
    precosCadastrados: await precosTodosP,
    financeiroVigente: await financeiroP,
    regimeTributario: await regimeP,
    impostosInformados: await impostosP,
    centrosAtivos: await centrosP,
    feriadosDoAno: await feriadosP,
    atividadesAtivas: await atividadesP,
    contaAzulConectada: (await contaAzulP) > 0,
    ...(await resumoDaEmpresaEDoCadastro(empresaP, cadastroP)),
  };
}

async function resumoDaEmpresaEDoCadastro(
  empresaP: ReturnType<typeof empresaService.buscar>,
  cadastroP: ReturnType<typeof empresaService.buscarMeuCadastro>,
): Promise<Pick<ContagensDeConfiguracao, 'empresaFaltando' | 'empresaObrigatorios' | 'cadastroCompleto' | 'cadastroComecado'>> {
  const empresa = await empresaP;
  const cadastro = await cadastroP;
  const temCargo = !!cadastro?.cargo?.trim();
  const temVinculo = !!cadastro?.vinculo;
  return {
    empresaFaltando: camposQueFaltam(empresa).length,
    empresaObrigatorios: CAMPOS_OBRIGATORIOS_DA_EMPRESA.length,
    cadastroCompleto: temCargo && temVinculo && !!cadastro?.valorPreenchido,
    cadastroComecado: temVinculo,
  };
}
