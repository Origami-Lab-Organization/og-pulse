import { describe, expect, it } from 'vitest';
import {
  acessoAoPortfolio,
  alcanceInicial,
  colunasDoPortfolio,
  equipeDoFiltro,
  filtroDaEquipe,
  gerenteDoFiltro,
  rotuloDoAlcance,
} from '@/lib/acessoAoPortfolio';
import type { CapabilityKey } from '@/lib/access/capabilities';

/**
 * US-0089 — o Portfólio abre para todos que leem projetos; `portfolio:ler` decide o alcance e
 * `financeiro:ler`, os valores. A regra pura (`acessoAoPortfolio`).
 */

const com = (...capacidades: CapabilityKey[]) => (c: CapabilityKey) => capacidades.includes(c);
const COLABORADOR = ['projeto:ler', 'timesheet-proprio:apontar'] as CapabilityKey[];
const GERENTE = ['projeto:ler', 'projeto:editar', 'portfolio:ler', 'financeiro:ler'] as CapabilityKey[];
const PORTFOLIO_SEM_FINANCEIRO = ['projeto:ler', 'portfolio:ler'] as CapabilityKey[];

describe('acessoAoPortfolio', () => {
  it('Colaborador: só os projetos dele, sem valores nem metas', () => {
    expect(acessoAoPortfolio(com(...COLABORADOR))).toEqual({ todosOsProjetos: false, valores: false, metas: false });
  });

  it('Gerente: todos os projetos, valores e metas (nada muda)', () => {
    expect(acessoAoPortfolio(com(...GERENTE))).toEqual({ todosOsProjetos: true, valores: true, metas: true });
  });

  it('portfolio:ler sem financeiro:ler: todos os projetos, sem valores e sem metas (como a policy)', () => {
    expect(acessoAoPortfolio(com(...PORTFOLIO_SEM_FINANCEIRO))).toEqual({ todosOsProjetos: true, valores: false, metas: false });
  });

  it('financeiro:ler sem portfolio:ler: valores dos projetos dele e as metas da empresa', () => {
    expect(acessoAoPortfolio(com('projeto:ler', 'financeiro:ler'))).toEqual({ todosOsProjetos: false, valores: true, metas: true });
  });
});

describe('colunasDoPortfolio: sem financeiro:ler, a consulta nem pede o financeiro', () => {
  it('sem valores: nem o contrato nem as parcelas', () => {
    const colunas = colunasDoPortfolio(false);
    expect(colunas).not.toMatch(/project_financials|project_installments|total_value|installments/);
    expect(colunas).toMatch(/\bname\b/);
    expect(colunas).toMatch(/portfolio_stage/);
    expect(colunas).toMatch(/manager_id/);
  });

  it('com valores: o contrato e as parcelas, como antes', () => {
    const colunas = colunasDoPortfolio(true);
    expect(colunas).toMatch(/financials:project_financials\(total_value\)/);
    expect(colunas).toMatch(/installments:project_installments\(value, status, due_date\)/);
  });

  it('nunca pede as condições comerciais nem `*` (US-0087)', () => {
    for (const colunas of [colunasDoPortfolio(true), colunasDoPortfolio(false)]) {
      expect(colunas).not.toMatch(/\*|success_fee_percent|installments_count|payment_method/);
    }
  });
});

describe('o recorte de quem não tem portfolio:ler', () => {
  it('projetos que gere ou de cuja equipe faz parte', () => {
    expect(filtroDaEquipe('emp-1', ['p1', 'p2'])).toBe('manager_id.eq.emp-1,id.in.(p1,p2)');
  });

  it('sem equipe: só os que gere', () => {
    expect(filtroDaEquipe('emp-1', [])).toBe('manager_id.eq.emp-1');
  });

  it('o Colaborador abre em todos os dele, sem filtro de GP; a lista é recortada pela equipe', () => {
    const acesso = acessoAoPortfolio(com(...COLABORADOR));
    expect(alcanceInicial(acesso, false)).toBe('all');
    expect(gerenteDoFiltro(acesso, 'mine', 'emp-1')).toBe('');
    expect(equipeDoFiltro(acesso, 'emp-1')).toBe('emp-1');
    expect(rotuloDoAlcance(acesso, 'all')).toBe('Meus projetos');
  });

  it('o GP abre nos próprios e troca para todos; o admin abre em todos; ninguém é recortado pela equipe', () => {
    const acesso = acessoAoPortfolio(com(...GERENTE));
    expect(alcanceInicial(acesso, false)).toBe('mine');
    expect(alcanceInicial(acesso, true)).toBe('all');
    expect(gerenteDoFiltro(acesso, 'mine', 'emp-1')).toBe('emp-1');
    expect(gerenteDoFiltro(acesso, 'all', 'emp-1')).toBe('');
    expect(equipeDoFiltro(acesso, 'emp-1')).toBeUndefined();
    expect(rotuloDoAlcance(acesso, 'all')).toBe('Todos os projetos');
  });
});
