import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0093 no MCP da Prospecção (Cenário 8, decisão 7): o Ganho pelo chat cria o projeto com as
 * mesmas perguntas da tela e a mesma função do banco (TD-0022). Sem o GP, a confirmação das parcelas
 * ou a decisão do CNPJ, nada é gravado e a resposta traz o que perguntar; com tudo, uma chamada só a
 * `registrar_ganho_com_projeto`. A correção de um Ganho já registrado continua com `mark_prospect_won`.
 * O banco é falso aqui: o `supabase.ts` devolve as linhas e anota as RPCs chamadas.
 */

type Erro = { code?: string; message?: string } | null;

const banco = vi.hoisted(() => ({
  rpcs: [] as Array<{ rpc: string; args: unknown }>,
  respostas: {} as Record<string, { data?: unknown; error?: Erro }>,
  orcamentos: [] as unknown[],
  contato: null as unknown,
}));

vi.mock('../../apps/mcp-prospeccao/src/supabase', () => {
  const consulta = (tabela: string) => {
    const linhas = () => (tabela === 'budgets' ? banco.orcamentos : []);
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      maybeSingle: async () => ({ data: banco.contato, error: null }),
      then: (ok: (r: { data: unknown[]; error: null }) => unknown) => Promise.resolve({ data: linhas(), error: null }).then(ok),
    };
    return q;
  };
  const cliente = {
    from: consulta,
    rpc: async (rpc: string, args: unknown) => {
      banco.rpcs.push({ rpc, args });
      const r = banco.respostas[rpc] ?? {};
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
  return {
    getSupabase: async () => cliente,
    currentEmployee: async () => ({ employeeId: 'emp-1', tenantId: 't1', nome: 'Aline' }),
    PulseNotAuthenticatedError: class extends Error {},
  };
});

import { criarProjetoDoGanho, registrarGanho } from '../../apps/mcp-prospeccao/src/ganho';
import { ProspeccaoError } from '../../apps/mcp-prospeccao/src/data';
import { reais } from '../../apps/mcp-prospeccao/src/format';
import type { ProspectWithCompany } from '@/types/prospect';

const CNPJ = '11222333000181';
const PARCELAS = [
  { numero: 1, valor: 3000, vencimento: '2027-02-10', emissao: '2027-01-04' },
  { numero: 2, valor: 3000, vencimento: '2027-03-10', emissao: '2027-02-04' },
];
const CONFIRMADAS = [
  { vencimento: '2027-02-15', emissao: '2027-01-05' },
  { vencimento: '2027-03-15', emissao: '2027-02-05' },
];

const contato = (stage: string, extra: Partial<ProspectWithCompany> = {}) =>
  ({
    id: 'p1',
    stage,
    contact_name: 'Ana',
    won_on: null,
    won_value: null,
    converted_at: null,
    company: { id: 'c1', name: 'Acme', cnpj: CNPJ },
    ...extra,
  }) as unknown as ProspectWithCompany;

const comTudo = { gpId: 'gp-1', parcelas: CONFIRMADAS, cnpjDeFaturamento: '11.222.333/0001-81' };
const nomesDasRpcs = () => banco.rpcs.map((r) => r.rpc);
const gravou = () => nomesDasRpcs().some((r) => ['registrar_ganho_com_projeto', 'mark_prospect_won', 'criar_projeto_do_ganho'].includes(r));

beforeEach(() => {
  banco.rpcs = [];
  banco.orcamentos = [{ id: 'e1', title: 'Portal do cliente', status: 'sent', final_total: 6000, enviado_em: null }];
  banco.contato = contato('ganho', { won_on: '2026-12-03', won_value: 6000 });
  banco.respostas = {
    parcelas_do_ganho: { data: PARCELAS },
    gestores_de_projeto: { data: [{ id: 'gp-1', nome: 'Bruno' }, { id: 'gp-2', nome: 'Carla' }] },
    registrar_ganho_com_projeto: { data: 'proj-1' },
    criar_projeto_do_ganho: { data: 'proj-2' },
    get_employee_directory: { data: [{ id: 'gp-1', nome: 'Bruno' }] },
  };
});

describe('mark_contact_won: Ganho novo sem as respostas da pessoa', () => {
  it('sem GP, parcelas nem CNPJ, não grava e devolve o que perguntar', async () => {
    const texto = await registrarGanho(contato('proposta'), {});

    expect(gravou()).toBe(false);
    expect(texto).toContain('Nada foi gravado');
    expect(texto).toMatch(/Bruno — `gp-1`[\s\S]*Carla — `gp-2`/);
    expect(texto).toContain(`1ª · ${reais(3000)} · emissão da NF 04/01/2027 · vencimento 10/02/2027`);
    expect(texto).toContain('[{"vencimento":"2027-02-10","emissao":"2027-01-04"},{"vencimento":"2027-03-10","emissao":"2027-02-04"}]');
    expect(texto).toContain('sugerido: o da empresa, 11.222.333/0001-81');
    expect(banco.rpcs).toContainEqual({ rpc: 'parcelas_do_ganho', args: { p_budget_id: 'e1' } });
    expect(banco.rpcs).toContainEqual({ rpc: 'gestores_de_projeto', args: { p_tenant_id: 't1' } });
  });

  it('faltando só o GP, pergunta só o GP', async () => {
    const texto = await registrarGanho(contato('proposta'), { ...comTudo, gpId: undefined });

    expect(gravou()).toBe(false);
    expect(texto).toContain('GP do projeto');
    expect(texto).not.toContain('Parcelas do orçamento');
    expect(texto).not.toContain('CNPJ de faturamento');
  });

  it('com parcelas a menos que o orçamento, pede a confirmação de todas', async () => {
    const texto = await registrarGanho(contato('proposta'), { ...comTudo, parcelas: CONFIRMADAS.slice(0, 1) });

    expect(gravou()).toBe(false);
    expect(texto).toContain('Vieram 1 parcela(s); o orçamento tem 2.');
  });

  it('sem decidir o CNPJ, pergunta: o sugerido, outro ou pendente', async () => {
    const texto = await registrarGanho(contato('proposta'), { ...comTudo, cnpjDeFaturamento: undefined });

    expect(gravou()).toBe(false);
    expect(texto).toContain('cnpj_pendente=true');
  });

  it('CNPJ com dígito verificador errado é recusado antes de chamar o banco', async () => {
    await expect(registrarGanho(contato('proposta'), { ...comTudo, cnpjDeFaturamento: '11.222.333/0001-82' })).rejects.toThrow(
      'CNPJ de faturamento inválido: confira os dígitos.',
    );
    expect(gravou()).toBe(false);
  });

  it('orçamento por hora (sem parcela fixa) não pede parcelas', async () => {
    banco.respostas.parcelas_do_ganho = { data: [] };

    await registrarGanho(contato('proposta'), { ...comTudo, parcelas: undefined });

    expect(nomesDasRpcs()).toContain('registrar_ganho_com_projeto');
  });
});

describe('mark_contact_won: Ganho novo com tudo', () => {
  it('chama registrar_ganho_com_projeto com as parcelas na ordem, o CNPJ só com dígitos e confirmado', async () => {
    const texto = await registrarGanho(contato('proposta'), { ...comTudo, data: '2026-12-02', servicoId: 's-mvp' });

    const chamada = banco.rpcs.find((r) => r.rpc === 'registrar_ganho_com_projeto');
    expect(chamada?.args).toEqual({
      p_prospect_id: 'p1',
      p_won_on: '2026-12-02',
      p_gp_id: 'gp-1',
      p_parcelas: CONFIRMADAS,
      p_budget_id: 'e1',
      p_cnpj: CNPJ,
      p_cnpj_confirmado: true,
      p_service_id: 's-mvp',
    });
    expect(nomesDasRpcs()).not.toContain('mark_prospect_won');
    expect(texto).toContain('Proposta → **Ganho**');
    expect(texto).toContain('Projeto "Portal do cliente" criado em Planejamento (`proj-1`), com GP Bruno.');
  });

  it('com o CNPJ pendente, vai nulo e sem confirmação (o banco usa o da matriz)', async () => {
    const texto = await registrarGanho(contato('proposta'), { ...comTudo, cnpjDeFaturamento: undefined, cnpjPendente: true });

    const chamada = banco.rpcs.find((r) => r.rpc === 'registrar_ganho_com_projeto');
    expect(chamada?.args).toMatchObject({ p_cnpj: null, p_cnpj_confirmado: false });
    expect(texto).toContain('CNPJ de faturamento pendente');
  });

  it('o CNPJ e o pendente juntos são recusados', async () => {
    await expect(registrarGanho(contato('proposta'), { ...comTudo, cnpjPendente: true })).rejects.toThrow('não os dois');
    expect(gravou()).toBe(false);
  });

  it('a recusa do banco (PU001) chega ao chat com a frase dele', async () => {
    const frase = 'Escolha o GP do projeto entre as pessoas que gerem projetos.';
    banco.respostas.registrar_ganho_com_projeto = { error: { code: 'PU001', message: frase } };

    const erro = await registrarGanho(contato('proposta'), comTudo).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ProspeccaoError);
    expect((erro as Error).message).toBe(frase);
  });
});

describe('mark_contact_won: correção de um Ganho já registrado', () => {
  it('usa mark_prospect_won, sem pedir GP nem criar projeto', async () => {
    const texto = await registrarGanho(contato('ganho', { won_on: '2026-12-01', won_value: 6000 }), { valor: 6500 });

    expect(banco.rpcs).toEqual([
      { rpc: 'mark_prospect_won', args: { p_prospect_id: 'p1', p_won_on: '2026-12-01', p_value: 6500, p_budget_id: null } },
    ]);
    // Desde a US-0100 a confirmação cita a Oportunidade pela empresa, não pelo contato.
    expect(texto).toContain('Ganho de Acme corrigido');
  });
});

describe('mark_contact_won fora de Proposta', () => {
  it('recusa antes de chamar o banco', async () => {
    await expect(registrarGanho(contato('qualificado'), comTudo)).rejects.toThrow('Ganho só de Proposta');
    expect(banco.rpcs).toEqual([]);
  });
});

describe('create_project_from_win: Ganho já registrado sem projeto', () => {
  beforeEach(() => {
    banco.orcamentos = [{ id: 'a1', title: 'Portal do cliente', status: 'approved', final_total: 6000, enviado_em: null }];
  });

  it('sem as respostas, não grava e pergunta pelas parcelas do orçamento aceito', async () => {
    const texto = await criarProjetoDoGanho(contato('ganho'), {});

    expect(gravou()).toBe(false);
    expect(banco.rpcs).toContainEqual({ rpc: 'parcelas_do_ganho', args: { p_budget_id: 'a1' } });
    expect(texto).toContain('chame create_project_from_win de novo');
  });

  it('com tudo, chama criar_projeto_do_ganho com os mesmos argumentos do projeto', async () => {
    await criarProjetoDoGanho(contato('ganho'), comTudo);

    expect(banco.rpcs.find((r) => r.rpc === 'criar_projeto_do_ganho')?.args).toEqual({
      p_prospect_id: 'p1',
      p_gp_id: 'gp-1',
      p_parcelas: CONFIRMADAS,
      p_cnpj: CNPJ,
      p_cnpj_confirmado: true,
    });
  });

  it('fora de Ganho, manda registrar o Ganho', async () => {
    await expect(criarProjetoDoGanho(contato('proposta'), comTudo)).rejects.toThrow('Registre o Ganho com mark_contact_won');
  });
});
