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

/** A cadeia de cada `.from('projects')`: até o fim da instrução ou a próxima consulta. */
function cadeiasDeProjects(texto: string): string[] {
  const achados: string[] = [];
  for (const m of texto.matchAll(/\.from\(\s*['"`]projects['"`]\s*\)/g)) {
    const resto = texto.slice((m.index ?? 0) + m[0].length);
    const fim = resto.search(/;\s*\n|\.from\(/);
    achados.push(resto.slice(0, fim === -1 ? 1200 : fim));
  }
  return achados;
}

/**
 * Os valores de status filtrados na cadeia. `.not('status', 'in', '(a,b)')` escapa do tipo
 * gerado; `.eq`, `.neq` e `.in` entram por garantia.
 */
function statusFiltrados(cadeia: string): string[] {
  const valores: string[] = [];
  for (const m of cadeia.matchAll(/\.not\(\s*'status'\s*,\s*'in'\s*,\s*'\(([^)]*)\)'\s*\)/g)) {
    valores.push(...m[1].split(',').map((v) => v.trim().replace(/^"|"$/g, '')));
  }
  for (const m of cadeia.matchAll(/\.(?:eq|neq)\(\s*'status'\s*,\s*'([^']*)'\s*\)/g)) valores.push(m[1]);
  for (const m of cadeia.matchAll(/\.in\(\s*'status'\s*,\s*\[([^\]]*)\]\s*\)/g)) {
    valores.push(...[...m[1].matchAll(/'([^']*)'/g)].map((v) => v[1]));
  }
  return valores;
}

describe('projects filtra status só com valores do enum project_status', () => {
  it('nenhum filtro de status de projects usa valor fora do enum (o archived dava 22P02)', async () => {
    const { Constants } = await import('@/integrations/supabase/types');
    const validos = new Set<string>(Constants.public.Enums.project_status);
    const foraDoEnum: string[] = [];
    for (const raiz of RAIZES) {
      for (const arquivo of arquivos(raiz)) {
        for (const cadeia of cadeiasDeProjects(readFileSync(arquivo, 'utf8'))) {
          for (const v of statusFiltrados(cadeia)) {
            if (!validos.has(v)) foraDoEnum.push(`${relative('.', arquivo)}: status '${v}'`);
          }
        }
      }
    }
    expect(foraDoEnum).toEqual([]);
  });

  it('a varredura pega o filtro antigo dos filtros das Análises', () => {
    const antigo = `.not('status', 'in', '("cancelled","archived")')`;
    expect(statusFiltrados(antigo)).toEqual(['cancelled', 'archived']);
  });
});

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
