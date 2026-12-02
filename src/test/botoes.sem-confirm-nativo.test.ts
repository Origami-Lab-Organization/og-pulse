import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Padrão de botões (Victor, 02/12/2026), US-0080: nenhuma ação se confirma com o `confirm()` do
 * navegador; a confirmação é sempre o `ConfirmarAcao`. Os arquivos do orçamento ficam de fora:
 * são da outra frente, que troca os dela depois.
 */

const RAIZ = join(__dirname, '..');

const FORA = [
  'components/budgets/',
  'lib/budget/',
  'pages/BudgetForm.tsx',
  'pages/BudgetDetail.tsx',
  'types/budget.ts',
  // Este próprio teste cita a chamada proibida.
  'test/botoes.sem-confirm-nativo.test.ts',
];

/** `confirm(` como chamada: não é método (`.confirm(`), nem parte de outro nome, nem declaração (`async confirm(`). */
const CHAMADA = /(?:\bwindow\.|\bglobalThis\.|(?<![.\w$]))confirm\s*\(/;
const DECLARACAO = /^\s*(?:async\s+|public\s+|private\s+|static\s+)*confirm\s*\([^)]*\)\s*(?::[^{]*)?\{/;

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) ? [caminho] : [];
  });
}

const relativo = (caminho: string) => relative(RAIZ, caminho).split(sep).join('/');

function chamadasNoArquivo(caminho: string): string[] {
  return readFileSync(caminho, 'utf8')
    .split('\n')
    .map((linha, i) => ({ linha, n: i + 1 }))
    .filter(({ linha }) => CHAMADA.test(linha) && !DECLARACAO.test(linha) && !linha.trim().startsWith('//') && !linha.trim().startsWith('*'))
    .map(({ linha, n }) => `${relativo(caminho)}:${n}: ${linha.trim()}`);
}

describe('sem confirm() nativo em src/', () => {
  it('a regra pega as formas proibidas e deixa passar método e declaração', () => {
    expect(CHAMADA.test('if (confirm(`Excluir?`)) {')).toBe(true);
    expect(CHAMADA.test('window.confirm("Excluir?")')).toBe(true);
    expect(CHAMADA.test('conciliacaoService.confirm(id)')).toBe(false);
    expect(CHAMADA.test('onConfirm()')).toBe(false);
    expect(DECLARACAO.test('  async confirm(matchId: string): Promise<void> {')).toBe(true);
  });

  it('nenhum arquivo fora do orçamento chama confirm()', () => {
    const achados = arquivos(RAIZ)
      .filter((caminho) => !FORA.some((fora) => relativo(caminho).startsWith(fora)))
      .flatMap(chamadasNoArquivo);
    expect(achados).toEqual([]);
  });
});
