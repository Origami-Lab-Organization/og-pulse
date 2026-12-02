import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { catalogoService } from '@/services/catalogoService';
import { todayLocalDateString } from '@/lib/formatters';
import { employeeService } from '@/services/employeeService';
import { employeeVersionService } from '@/services/employeeVersionService';
import { projectService } from '@/services/projectService';
import { serviceService } from '@/services/serviceService';
import type { ContractType } from '@/types/employee';
import type { MeuCadastroInicial, NovoServicoInicial, ServicoInicial } from '@/types/configuracaoInicial';

/**
 * Configuração inicial da conta nova (US-0067). `db` sem o genérico do schema: a coluna e a RPC
 * novas ainda não estão nos tipos gerados. Cada passo grava pelo caminho da tela correspondente.
 */
const db = supabase as unknown as SupabaseClient;

const LINHA_GERAL = 'Geral';
const CENTRO_DOS_SERVICOS = 'Operação';

/** Onde o valor mensal mora em cada vínculo. */
const CAMPO_DO_VALOR: Record<ContractType, 'salarioMensal' | 'proLabore' | 'valorContratoPj' | 'bolsaAuxilio'> = {
  CLT: 'salarioMensal',
  MENOR_APRENDIZ: 'salarioMensal',
  SOCIO: 'proLabore',
  PJ: 'valorContratoPj',
  ESTAGIO: 'bolsaAuxilio',
};

async function linhaGeral(tenantId: string): Promise<string> {
  const { data, error } = await db.from('service_lines').select('id').eq('tenant_id', tenantId).ilike('name', LINHA_GERAL).limit(1);
  if (error) throw error;
  if (data?.[0]) return data[0].id as string;
  const { data: nova, error: erroNova } = await db
    .from('service_lines')
    .insert({ tenant_id: tenantId, name: LINHA_GERAL, is_active: true, sort_order: 0 })
    .select('id')
    .single();
  if (erroNova) throw erroNova;
  return nova.id as string;
}

/** O centro onde a hora de projeto cai; sem ele, o primeiro ativo. */
async function centroDosServicos(tenantId: string): Promise<string> {
  const { data, error } = await db.from('cost_centers').select('id, name').eq('tenant_id', tenantId).eq('is_active', true).order('created_at');
  if (error) throw error;
  const centros = (data ?? []) as { id: string; name: string }[];
  const centro = centros.find((c) => c.name === CENTRO_DOS_SERVICOS) ?? centros[0];
  if (!centro) throw new Error('A conta não tem centro de custo ativo.');
  return centro.id;
}

/** O cadastro foi salvo, mas a versão do custo não: sobe até a tela em vez de ser engolida. */
export class VersaoDoCustoNaoGravadaError extends Error {
  readonly original: unknown;

  constructor(original: unknown) {
    super('Seu cadastro foi salvo, mas o custo não entrou no histórico. Confirme de novo.');
    this.name = 'VersaoDoCustoNaoGravadaError';
    this.original = original;
  }
}

/**
 * Sem versão, a de abertura (vigente desde a admissão, como no cadastro normal); com versão, um
 * marco a partir de hoje, como qualquer edição da ficha — o que já foi registrado antes fica.
 */
async function gravarVersaoDoCusto(employeeId: string): Promise<void> {
  try {
    const [empregado, versoes] = await Promise.all([
      employeeService.getById(employeeId),
      employeeVersionService.getVersions(employeeId),
    ]);
    if (!empregado) throw new Error('Cadastro não encontrado.'); // harness-ok: vira VersaoDoCustoNaoGravadaError logo abaixo
    if (versoes.length === 0) await employeeVersionService.createInitialVersion(employeeId, empregado);
    else await employeeVersionService.createVersionFromEmployee(employeeId, empregado, todayLocalDateString());
  } catch (e) {
    console.error('Versão do custo não gravada na configuração inicial:', e);
    throw new VersaoDoCustoNaoGravadaError(e);
  }
}

export const configuracaoInicialService = {
  /** Falha na leitura vira "já vista" (ADR-0032): o diálogo nunca abre por engano. */
  async jaVista(tenantId: string): Promise<boolean> {
    const { data, error } = await db.from('tenants').select('configuracao_inicial_vista_em').eq('id', tenantId).maybeSingle();
    if (error || !data) return true;
    return !!(data as { configuracao_inicial_vista_em: string | null }).configuracao_inicial_vista_em;
  },

  async marcarVista(tenantId: string): Promise<void> {
    const { error } = await db.rpc('marcar_configuracao_inicial_vista', { p_tenant_id: tenantId });
    if (error) throw error;
  },

  /**
   * O custo/hora dos projetos lê só `employee_versions`: o super-admin nasce sem versão
   * (register-tenant), então o passo grava a versão depois do custo recalculado — sem ela, a hora
   * dele sairia a custo zero. A versão vem depois do recálculo para levar o custo novo.
   */
  async salvarMeuCadastro(employeeId: string, cadastro: MeuCadastroInicial): Promise<void> {
    await employeeService.update(employeeId, {
      cargo: cadastro.cargo.trim(),
      tipoContratacao: cadastro.vinculo,
      [CAMPO_DO_VALOR[cadastro.vinculo]]: cadastro.valorMensal,
    });
    await employeeService.refreshEmployeeCostFields(employeeId);
    await gravarVersaoDoCusto(employeeId);
    await projectService.recalculateMemberCosts(employeeId);
  },

  /** O serviço nasce na linha "Geral" e fica ativo com o modelo de receita das formas escolhidas. */
  async criarServico(tenantId: string, novo: NovoServicoInicial): Promise<ServicoInicial> {
    const [serviceLineId, costCenterId] = await Promise.all([linhaGeral(tenantId), centroDosServicos(tenantId)]);
    const servico = await catalogoService.salvarServico({
      tenantId,
      id: null,
      dados: { serviceLineId, costCenterId, name: novo.nome.trim() },
      modelosNovos: [novo.formas],
      modelosRemovidos: [],
    });
    return { id: servico.id, nome: servico.name, formas: novo.formas };
  },

  async removerServico(id: string): Promise<void> {
    await serviceService.delete(id);
  },
};
