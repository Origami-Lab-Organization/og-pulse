import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `projects` tem duas chaves para `employees` em produção (`projects_manager_id_fkey` e
 * `projects_onedrive_linked_by_fkey`). Embutir `employees(...)` a partir de `projects` sem dizer
 * qual chave faz o PostgREST recusar a consulta inteira (PGRST201) — foi o que deixou vazios os
 * filtros de gerente e de projeto das Análises e derrubou a receita e as finanças por projeto.
 * O banco falso dos testes não conhece a ambiguidade: esta varredura é a prova no código.
 */

const RAIZES = ['src', 'apps'];
const IGNORAR = new Set(['node_modules', 'dist', 'test', 'integrations']);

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

/** O `.select(...)` logo depois de cada `.from('projects')`. */
function selectsDeProjects(texto: string): string[] {
  const achados: string[] = [];
  for (const m of texto.matchAll(/\.from\(\s*['"`]projects['"`]\s*\)\s*\.select\(\s*(['"`])([\s\S]*?)\1/g)) {
    achados.push(m[2]);
  }
  return achados;
}

describe('projects embute employees sempre dizendo a chave', () => {
  it('nenhum select de projects pede employees(...) sem !chave', () => {
    const ambiguos: string[] = [];
    for (const raiz of RAIZES) {
      for (const arquivo of arquivos(raiz)) {
        for (const sel of selectsDeProjects(readFileSync(arquivo, 'utf8'))) {
          if (/\bemployees\s*\(/.test(sel)) ambiguos.push(`${relative('.', arquivo)}: ${sel.trim().slice(0, 80)}`);
        }
      }
    }
    expect(ambiguos).toEqual([]);
  });

  it('a varredura pega o caso que quebrou as Análises', () => {
    const antigo = ".from('projects').select('manager_id, manager:employees(id, nome)')";
    const corrigido = ".from('projects').select('manager_id, manager:employees!projects_manager_id_fkey(id, nome)')";
    expect(selectsDeProjects(antigo).some((s) => /\bemployees\s*\(/.test(s))).toBe(true);
    expect(selectsDeProjects(corrigido).some((s) => /\bemployees\s*\(/.test(s))).toBe(false);
  });
});
