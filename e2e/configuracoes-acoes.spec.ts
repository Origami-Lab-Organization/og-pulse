import { expect, test, type Locator, type Page } from '@playwright/test';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * Victor, 02/12/2026: nas Configurações o topo leva só o título; as ações da página ficam à direita
 * da primeira linha que a tela já tem, nunca numa linha só delas. Aqui, a barra da lista (Custo da
 * Hora), a linha das abas (Alertas, em abas desde 05/12/2026) e o cabeçalho do primeiro cartão da
 * coluna da direita (Financeiro). As abas de Perfis estão em `perfis-de-acesso`.
 */

const ALVO = '#pulse-acoes-da-pagina';

async function caixa(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

/** `botao` está na mesma linha de `referencia` (o centro dele cai na altura dela) e à direita dela. */
async function aDireitaNaMesmaLinha(referencia: Locator, botao: Locator) {
  const ref = await caixa(referencia);
  const b = await caixa(botao);
  const centro = b.y + b.height / 2;
  expect(centro).toBeGreaterThanOrEqual(ref.y);
  expect(centro).toBeLessThanOrEqual(ref.y + ref.height);
  expect(b.x).toBeGreaterThanOrEqual(ref.x + ref.width);
}

async function topoSemAcoes(page: Page, nomes: string[]) {
  const topo = page.getByRole('banner');
  for (const nome of nomes) await expect(topo.getByRole('button', { name: nome })).toHaveCount(0);
  await expect(topo.locator(ALVO)).toHaveCount(0);
  await expect(page.locator(ALVO)).toHaveCount(1);
}

test('Custo da Hora: "+ Novo papel" e Salvar à direita da barra da lista, não no topo', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/precos');
  await expect(page.getByRole('heading', { name: 'Custo da Hora' })).toBeVisible();

  const novo = page.getByRole('button', { name: 'Novo papel' });
  await expect(novo).toBeVisible();
  await topoSemAcoes(page, ['Novo papel', 'Salvar']);
  await aDireitaNaMesmaLinha(page.getByRole('searchbox', { name: 'Buscar papel' }), novo);
  await aDireitaNaMesmaLinha(page.getByRole('searchbox', { name: 'Buscar papel' }), page.getByRole('button', { name: 'Salvar' }));
  // Sem linha de reserva: a barra é a primeira linha da tela.
  await expect(page.locator('[data-acoes-da-pagina="reserva"]')).toBeHidden();
});

test('Alertas: Salvar à direita da linha das abas, não no topo', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/alertas');
  await expect(page.getByRole('tab', { name: 'Timesheet' })).toHaveAttribute('aria-selected', 'true');
  const ultimaAba = page.getByRole('tab', { name: 'Prazo da renovação' });
  await expect(ultimaAba).toBeVisible();

  const salvar = page.getByRole('button', { name: 'Salvar' });
  await expect(salvar).toBeVisible();
  await topoSemAcoes(page, ['Salvar']);
  await aDireitaNaMesmaLinha(ultimaAba, salvar);
  await expect(page.locator('[data-acoes-da-pagina="reserva"]')).toBeHidden();
});

test('Financeiro: um Salvar só, acima das duas colunas, que começam alinhadas; vigência só com a política alterada', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/financeiro');
  const titulo = page.getByRole('heading', { name: 'Meta de projeto', exact: true });
  await expect(titulo).toBeVisible();

  const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
  await expect(salvar).toBeVisible();
  await expect(salvar).toBeDisabled();
  await expect(page.getByRole('button', { name: /salvar/i })).toHaveCount(1);
  await topoSemAcoes(page, ['Salvar']);
  // O Salvar fica acima das duas colunas, e os títulos dos dois cartões de cima ficam na mesma altura.
  const bSalvar = await caixa(salvar);
  const bMeta = await caixa(titulo);
  const bPolitica = await caixa(page.getByRole('heading', { name: 'Política de preço', exact: true }));
  expect(bSalvar.y + bSalvar.height).toBeLessThanOrEqual(bPolitica.y);
  expect(Math.abs(bMeta.y - bPolitica.y)).toBeLessThanOrEqual(2);
  expect(bSalvar.x).toBeGreaterThan(bMeta.x);
  await expect(page.locator('[data-acoes-da-pagina="reserva"]')).toBeHidden();

  // Só a meta do portfólio: sem vigência.
  await page.getByLabel('Margem bruta do portfólio').fill('40');
  await expect(salvar).toBeEnabled();
  await expect(page.getByLabel('Vale a partir de')).toHaveCount(0);

  // A política mudou: a vigência aparece junto do Salvar, no mesmo cabeçalho.
  await page.getByLabel('Comissão máxima').fill('7');
  await expect(page.getByLabel('Vale a partir de')).toBeVisible();
  await expect(page.locator(ALVO).getByLabel('Vale a partir de')).toBeVisible();
});
