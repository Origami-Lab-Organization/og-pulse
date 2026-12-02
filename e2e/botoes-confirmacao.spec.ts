import { expect, test, type Locator, type Page } from '@playwright/test';
import { ligarSupabaseFalso, TENANT } from './fakes/supabaseFalso';

/**
 * Padrão de botões (Victor, 02/12/2026), US-0080: remover pede a confirmação única do sistema, com
 * o verbo em vermelho; o Cancelar não grava nada. No navegador de verdade, sobre o Supabase falso.
 */

const PERFIL_SEM_PESSOAS = { id: 'estagio', tenant_id: TENANT, name: 'Estagiário', is_default: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };

/** A cor de fundo que o token `bg-destructive` dá, medida num elemento de prova. */
async function vermelhoDoTema(page: Page) {
  return page.evaluate(() => {
    const prova = document.createElement('div');
    prova.className = 'bg-destructive';
    document.body.appendChild(prova);
    const cor = getComputedStyle(prova).backgroundColor;
    prova.remove();
    return cor;
  });
}

const fundo = (botao: Locator) => botao.evaluate((el) => getComputedStyle(el).backgroundColor);

async function pedirRemocao(page: Page) {
  await page.getByRole('button', { name: 'Estagiário', exact: true }).click();
  await page.getByRole('dialog', { name: 'Estagiário' }).getByRole('button', { name: 'Remover' }).click();
  return page.getByRole('alertdialog', { name: 'Remover o perfil "Estagiário"?' });
}

test('remover perfil: confirmação em vermelho; Cancelar não remove, Remover remove', async ({ page }) => {
  const { conta, gravacoes } = await ligarSupabaseFalso(page);
  conta.tenant_roles.push(PERFIL_SEM_PESSOAS);
  const remocoes = () => gravacoes.filter((g) => g.metodo === 'DELETE' && g.tabela === 'tenant_roles');

  await page.goto('/configuracoes/perfis?aba=capacidades');
  await expect(page.getByRole('heading', { name: 'Capacidades por perfil' })).toBeVisible();

  const confirmacao = await pedirRemocao(page);
  await expect(confirmacao).toBeVisible();
  const remover = confirmacao.getByRole('button', { name: 'Remover' });
  await expect(remover).toHaveClass(/\bbg-destructive\b/);
  expect(await fundo(remover)).toBe(await vermelhoDoTema(page));
  // O foco começa no Cancelar: Enter por engano não remove.
  await expect(confirmacao.getByRole('button', { name: 'Cancelar' })).toBeFocused();

  await confirmacao.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmacao).toBeHidden();
  expect(remocoes()).toHaveLength(0);

  const outraVez = await pedirRemocao(page);
  await outraVez.getByRole('button', { name: 'Remover' }).click();
  await expect.poll(() => remocoes().length).toBe(1);
  expect(remocoes()[0].url).toContain('id=eq.estagio');
});
