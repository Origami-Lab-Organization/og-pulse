import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * US-0086 / ADR-0059 — o custo/hora sai do alcance de `authenticated` por coluna: o SELECT de
 * `cost_per_hour` (lançamentos, planejado legado, alocações) e de `project_members.hourly_rate`
 * é revogado, e quem lê o financeiro lê pelas views `*_com_custo`.
 *
 * Com o privilégio por coluna, `select('*')`, `.select()` depois de gravar (RETURNING *) e pedir a
 * coluna de custo na tabela passam a falhar com 42501 — para todo mundo, GP inclusive. O banco
 * falso dos testes não conhece privilégio de coluna, então esta varredura é a prova no código: nenhuma
 * leitura dessas quatro tabelas pede `*` nem custo.
 */

const RAIZES = ['src', 'apps'];
const IGNORAR = new Set(['node_modules', 'dist', 'test', 'integrations']);
const TABELAS = ['project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members'];
const COLUNAS_DE_CUSTO = /\b(cost_per_hour|hourly_rate)\b/;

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

/** O trecho da consulta: do `.from('tabela')` até o fim da instrução ou a próxima consulta. */
function consultas(texto: string, tabela: string): string[] {
  const achados: string[] = [];
  const padrao = new RegExp(`\\.from\\(\\s*['"\`]${tabela}['"\`]`, 'g');
  let m: RegExpExecArray | null;
  while ((m = padrao.exec(texto))) {
    const resto = texto.slice(m.index + m[0].length);
    const fim = resto.search(/;\s*\n|\.from\(|leituraComCusto\(|\bsupabase\b/);
    achados.push(resto.slice(0, fim === -1 ? 600 : Math.min(fim, 1200)));
  }
  return achados;
}

/** Só a parte de leitura: `.select(...)`, o que vai voltar ao front. */
function leituras(trecho: string): string[] {
  return [...trecho.matchAll(/\.select\(([^)]*(?:\([^)]*\)[^)]*)*)\)/g)].map((m) => m[1]);
}

function problemas(): string[] {
  const achados: string[] = [];
  for (const raiz of RAIZES) {
    for (const arquivo of arquivos(raiz)) {
      const texto = readFileSync(arquivo, 'utf8');
      for (const tabela of TABELAS) {
        for (const trecho of consultas(texto, tabela)) {
          for (const sel of leituras(trecho)) {
            const nome = `${relative('.', arquivo)} (${tabela})`;
            if (sel.trim() === '') achados.push(`${nome}: .select() sem colunas`);
            if (/^\s*['"`]\s*\*/.test(sel)) achados.push(`${nome}: select('*')`);
            if (COLUNAS_DE_CUSTO.test(sel.replace(/budget_roles?\([^)]*\)/g, ''))) achados.push(`${nome}: pede coluna de custo`);
          }
        }
      }
    }
  }
  return achados;
}

describe('US-0086 — nenhuma leitura das tabelas de hora pede custo ou *', () => {
  it('as quatro tabelas só são lidas com colunas explícitas e sem custo (o custo vem das views *_com_custo)', () => {
    expect(problemas()).toEqual([]);
  });

  it('embute as quatro tabelas sem * e sem custo', () => {
    const embutidos: string[] = [];
    for (const raiz of RAIZES) {
      for (const arquivo of arquivos(raiz)) {
        const texto = readFileSync(arquivo, 'utf8');
        for (const m of texto.matchAll(/(project_members|project_timesheets|project_member_months|project_role_allocations)(?:!inner)?\s*\(([^)]*)\)/g)) {
          if (/\*|hourly_rate|cost_per_hour/.test(m[2])) embutidos.push(`${relative('.', arquivo)}: ${m[1]}(${m[2].trim()})`);
        }
      }
    }
    expect(embutidos).toEqual([]);
  });
});
