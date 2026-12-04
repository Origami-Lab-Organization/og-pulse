import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * US-0087, cenário 2 — as condições comerciais do projeto (`success_fee_percent`,
 * `installments_count`, `payment_method`) saem do alcance de `authenticated` por coluna, como o
 * custo/hora na US-0086 (ADR-0059): `projects` dá SELECT por coluna, de todas menos as três, e quem
 * tem `financeiro:ler` as lê pela view `projects_condicoes_comerciais`.
 *
 * Com o privilégio por coluna, `select('*')`, `.select()` depois de gravar (RETURNING *), embutir
 * `projects(*)` e pedir uma das três na tabela dão 42501 — para todo mundo, GP inclusive. O banco
 * falso dos testes não conhece privilégio de coluna: esta varredura é a prova no código.
 *
 * E a outra ponta: coluna nova em `projects` nasce sem SELECT para `authenticated`. Toda migration
 * depois da contração que acrescenta coluna em `projects` precisa do `GRANT SELECT (coluna)`.
 *
 * As Edge Functions que leem com a sessão da pessoa (`SUPABASE_ANON_KEY` + o token dela) também são
 * `authenticated`: entram na varredura. As que só usam a service role não são afetadas.
 */

const RAIZES = ['src', 'apps'];
const IGNORAR = new Set(['node_modules', 'dist', 'test', 'integrations']);
const CONDICOES = /\b(success_fee_percent|installments_count|payment_method)\b/;
const MIGRATIONS = 'supabase/migrations';
const EDGE_FUNCTIONS = 'supabase/functions';
// A contração: escrita como 20261203131000, aplicada com o número novo (04/12/2026).
const CONTRACAO = '20261204110500';

/** Edge Functions que montam cliente com a sessão da pessoa: leem como `authenticated`. */
function edgeFunctionsDaSessao(): string[] {
  return arquivos(EDGE_FUNCTIONS).filter((arquivo) => readFileSync(arquivo, 'utf8').includes('SUPABASE_ANON_KEY'));
}

function arquivos(dir: string): string[] {
  let saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome)) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida = saida.concat(arquivos(caminho));
    else if (/\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

/** O trecho da consulta: do `.from('projects')` até o fim da instrução ou a próxima consulta. */
function consultasDeProjects(texto: string): string[] {
  const achados: string[] = [];
  const padrao = /\.from\(\s*['"`]projects['"`]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = padrao.exec(texto))) {
    const resto = texto.slice(m.index + m[0].length);
    const fim = resto.search(/;\s*\n|\.from\(|\bsupabase\b/);
    achados.push(resto.slice(0, fim === -1 ? 600 : Math.min(fim, 1200)));
  }
  return achados;
}

/** Só a parte de leitura: `.select(...)`, o que volta ao front. */
function leituras(trecho: string): string[] {
  return [...trecho.matchAll(/\.select\(([^)]*(?:\([^)]*\)[^)]*)*)\)/g)].map((m) => m[1]);
}

function problemasNasLeituras(): string[] {
  const achados: string[] = [];
  for (const arquivo of [...RAIZES.flatMap(arquivos), ...edgeFunctionsDaSessao()]) {
    const texto = readFileSync(arquivo, 'utf8');
    for (const trecho of consultasDeProjects(texto)) {
      for (const sel of leituras(trecho)) {
        const nome = relative('.', arquivo);
        if (sel.trim() === '') achados.push(`${nome}: .select() sem colunas`);
        if (/^\s*['"`]\s*\*/.test(sel)) achados.push(`${nome}: select('*')`);
        if (CONDICOES.test(sel)) achados.push(`${nome}: pede condição comercial na tabela`);
      }
    }
  }
  return achados;
}

describe('US-0087 — nenhuma leitura de projects pede * nem as condições comerciais', () => {
  it('projects só é lida com colunas explícitas e sem as condições (que vêm da view)', () => {
    expect(problemasNasLeituras()).toEqual([]);
  });

  it('projects é embutida sem * e sem as condições', () => {
    const embutidos: string[] = [];
    for (const arquivo of [...RAIZES.flatMap(arquivos), ...edgeFunctionsDaSessao()]) {
      const texto = readFileSync(arquivo, 'utf8');
      for (const m of texto.matchAll(/\bprojects(?:![a-z_]+)?(?:!inner)?\s*\(([^)]*)\)/g)) {
        if (/\*/.test(m[1]) || CONDICOES.test(m[1])) embutidos.push(`${relative('.', arquivo)}: projects(${m[1].trim()})`);
      }
    }
    expect(embutidos).toEqual([]);
  });

  it('a lista de colunas do front não tem as condições comerciais', async () => {
    const { COLUNAS_DO_PROJETO } = await import('@/services/condicoesComerciaisService');
    expect(COLUNAS_DO_PROJETO).not.toMatch(CONDICOES);
    expect(COLUNAS_DO_PROJETO).not.toMatch(/\*/);
  });

  it('coluna nova em projects, depois da contração, vem com GRANT SELECT na mesma migration', () => {
    const semGrant = readdirSync(MIGRATIONS)
      .filter((nome) => nome.slice(0, 14) > CONTRACAO)
      .filter((nome) => {
        const sql = readFileSync(join(MIGRATIONS, nome), 'utf8');
        const criaColuna = /alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?projects\s+add\s+column/i.test(sql);
        const concede = /grant\s+select\s*\([^)]*\)\s+on\s+(?:table\s+)?(?:public\.)?projects\s+to\s+authenticated/i.test(sql);
        return criaColuna && !concede;
      });
    expect(semGrant).toEqual([]);
  });
});
