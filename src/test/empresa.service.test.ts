import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * PR #136: o CNPJ da conta vai ao banco só com dígitos, como o autocadastro (`register-tenant`)
 * grava e compara. Com máscara, a conta deixava de ser achada e o mesmo CNPJ abria outra conta.
 * Um PostgREST falso guarda o que foi enviado em cada update.
 */

const updates: Array<Record<string, unknown>> = [];
let linhaLida: Record<string, unknown> | null = null;

function construtor() {
  const chain = {
    update(valores: Record<string, unknown>) {
      updates.push(valores);
      return chain;
    },
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: linhaLida, error: null }),
    then: (resolve: (r: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve({ error: null }).then(resolve, reject),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => construtor() },
}));

import { EMPRESA_VAZIA, mesmosDados } from '@/lib/configuracoes/empresa';
import { empresaService } from '@/services/empresaService';

describe('empresaService — CNPJ da conta', () => {
  beforeEach(() => {
    updates.length = 0;
    linhaLida = null;
  });

  it('grava só os dígitos do CNPJ digitado com máscara', async () => {
    await empresaService.salvar('tenant-1', { ...EMPRESA_VAZIA, cnpj: '12.345.678/0001-90' });
    expect(updates).toHaveLength(1);
    expect(updates[0].cnpj).toBe('12345678000190');
  });

  it('CNPJ vazio vira nulo', async () => {
    await empresaService.salvar('tenant-1', { ...EMPRESA_VAZIA, cnpj: ' ./- ' });
    expect(updates[0].cnpj).toBeNull();
  });

  it('lê os dígitos do banco e devolve formatado para a tela', async () => {
    linhaLida = { cnpj: '12345678000190', razao_social: 'Acme Ltda' };
    const dados = await empresaService.buscar('tenant-1');
    expect(dados.cnpj).toBe('12.345.678/0001-90');
    expect(dados.razao_social).toBe('Acme Ltda');
  });

  it('conta sem CNPJ continua vazia', async () => {
    linhaLida = { cnpj: null };
    const dados = await empresaService.buscar('tenant-1');
    expect(dados.cnpj).toBe('');
  });
});

describe('mesmosDados — CNPJ', () => {
  it('compara o CNPJ pelos dígitos', () => {
    const comMascara = { ...EMPRESA_VAZIA, cnpj: '12.345.678/0001-90' };
    expect(mesmosDados(comMascara, { ...EMPRESA_VAZIA, cnpj: '12345678000190' })).toBe(true);
    expect(mesmosDados(comMascara, { ...EMPRESA_VAZIA, cnpj: '12.345.678/0001-91' })).toBe(false);
  });
});
