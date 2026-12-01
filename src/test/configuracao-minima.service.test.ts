import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0065: as contagens da Visão geral não trazem linha nenhuma (só o total) e filtram pelo
 * tenant. Um PostgREST falso grava cada consulta para conferir o que foi pedido.
 */

interface Consulta {
  tabela: string;
  colunas: string;
  opcoes: { count?: string; head?: boolean };
  filtros: Array<[string, ...unknown[]]>;
}

const consultas: Consulta[] = [];
const respostas: Record<string, { count: number | null; error: { message: string } | null }> = {};

function construtor(tabela: string) {
  const consulta: Consulta = { tabela, colunas: '', opcoes: {}, filtros: [] };
  const chain = {
    select(colunas: string, opcoes: Consulta['opcoes']) {
      consulta.colunas = colunas;
      consulta.opcoes = opcoes;
      consultas.push(consulta);
      return chain;
    },
    eq: (...a: unknown[]) => (consulta.filtros.push(['eq', ...a]), chain),
    not: (...a: unknown[]) => (consulta.filtros.push(['not', ...a]), chain),
    gt: (...a: unknown[]) => (consulta.filtros.push(['gt', ...a]), chain),
    lte: (...a: unknown[]) => (consulta.filtros.push(['lte', ...a]), chain),
    or: (...a: unknown[]) => (consulta.filtros.push(['or', ...a]), chain),
    then: (resolve: (r: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(respostas[tabela] ?? { count: 0, error: null }).then(resolve, reject),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => construtor(tabela) },
}));

import { fetchContagensDeConfiguracao } from '@/services/configuracaoMinimaService';

const TENANT = 'tenant-1';

describe('fetchContagensDeConfiguracao', () => {
  beforeEach(() => {
    consultas.length = 0;
    for (const k of Object.keys(respostas)) delete respostas[k];
  });

  it('toda consulta é head:true com count exato e filtrada pelo tenant', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    expect(consultas.length).toBe(12);
    for (const c of consultas) {
      expect(c.opcoes).toEqual({ count: 'exact', head: true });
      expect(c.filtros).toContainEqual(['eq', 'tenant_id', TENANT]);
    }
  });

  it('nunca pede coluna de valor financeiro', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    const colunas = consultas.map((c) => c.colunas).join(',');
    expect(colunas).not.toMatch(/hourly_rate|percent|salar|cost\b/);
  });

  it('serviço só conta ativo e com centro de custo', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    const servicos = consultas.find((c) => c.tabela === 'services' && c.filtros.length > 1)!;
    expect(servicos.filtros).toContainEqual(['eq', 'is_active', true]);
    expect(servicos.filtros).toContainEqual(['not', 'cost_center_id', 'is', null]);
  });

  it('preço só conta papel ativo com valor acima de zero', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    const precos = consultas.find((c) => c.tabela === 'role_rates' && c.filtros.some((f) => f[0] === 'gt'))!;
    expect(precos.filtros).toContainEqual(['eq', 'status', 'active']);
    expect(precos.filtros).toContainEqual(['gt', 'hourly_rate', 0]);
  });

  it('feriado vale se é fixo ou do ano pedido', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2027);
    const feriados = consultas.find((c) => c.tabela === 'company_holidays')!;
    expect(feriados.filtros).toContainEqual(['or', 'holiday_type.eq.fixed,reference_year.eq.2027']);
    expect(feriados.filtros).toContainEqual(['eq', 'is_active', true]);
  });

  it('financeiro conta só versão já vigente', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    const fin = consultas.find((c) => c.tabela === 'financial_settings')!;
    const lte = fin.filtros.find((f) => f[0] === 'lte')!;
    expect(lte[1]).toBe('effective_from');
    expect(lte[2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('conta também o que foi começado: todos os serviços e os papéis sem valor', async () => {
    await fetchContagensDeConfiguracao(TENANT, 2026);
    const servicos = consultas.filter((c) => c.tabela === 'services');
    expect(servicos).toHaveLength(2);
    expect(servicos.some((c) => c.filtros.length === 1)).toBe(true);
    const precos = consultas.filter((c) => c.tabela === 'role_rates');
    expect(precos).toHaveLength(2);
    expect(precos.some((c) => !c.filtros.some((f) => f[0] === 'gt'))).toBe(true);
  });

  it('devolve as contagens e o Conta Azul como sim/não', async () => {
    respostas.tenant_roles = { count: 4, error: null };
    respostas.role_rates = { count: 2, error: null };
    respostas.conta_azul_connections = { count: 1, error: null };
    respostas.services = { count: null, error: null };
    const c = await fetchContagensDeConfiguracao(TENANT, 2026);
    expect(c.perfis).toBe(4);
    expect(c.precosComValor).toBe(2);
    expect(c.servicosCompletos).toBe(0);
    expect(c.contaAzulConectada).toBe(true);
  });

  it('erro de leitura estoura em vez de virar zero', async () => {
    respostas.cost_centers = { count: null, error: { message: 'permission denied' } };
    await expect(fetchContagensDeConfiguracao(TENANT, 2026)).rejects.toThrow(
      'Não foi possível contar os centros de custo: permission denied',
    );
  });
});
