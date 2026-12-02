import { expect, test, type Locator, type Page } from '@playwright/test';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import { MetodoHttp, RecursoDoPostgrest } from './fakes/tipos';

/**
 * US-0079 — Configurações › Atividades internas: as 5 padrão do Pulse num cartão, as da empresa
 * noutro. A padrão liga e desliga, sem excluir; a da empresa se cria pelo "+ Nova atividade", que
 * fica no cabeçalho do cartão "Da empresa".
 */

const cartao = (page: Page, titulo: string): Locator =>
  page.getByRole('heading', { name: titulo, exact: true }).locator('xpath=ancestor::div[contains(@class,"overflow-hidden")][1]');

async function caixa(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function abrir(page: Page) {
  const falso = await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/atividades');
  await expect(page.getByRole('heading', { name: 'Padrão do Pulse', exact: true })).toBeVisible();
  await expect(cartao(page, 'Da empresa').getByText('Hackathon')).toBeVisible();
  return falso;
}

test('dois cartões: Padrão do Pulse em cima, Da empresa embaixo com o "+ Nova atividade"', async ({ page }) => {
  await abrir(page);
  const padrao = cartao(page, 'Padrão do Pulse');
  const empresa = cartao(page, 'Da empresa');

  for (const nome of ['Administrativo', 'Comercial', 'Marketing', 'Atestado médico', 'Férias']) {
    await expect(padrao.getByRole('switch', { name: `${nome} ativa` })).toBeVisible();
  }
  await expect(padrao.getByRole('button', { name: /^Excluir/ })).toHaveCount(0);
  await expect(empresa.getByRole('button', { name: 'Excluir Hackathon' })).toBeVisible();
  expect((await caixa(padrao)).y).toBeLessThan((await caixa(empresa)).y);

  // O "+ Nova atividade" na linha do título "Da empresa", à direita, e em nenhum outro lugar.
  const novo = page.getByRole('button', { name: 'Nova atividade' });
  await expect(novo).toHaveCount(1);
  const titulo = await caixa(empresa.getByRole('heading', { name: 'Da empresa' }));
  const botao = await caixa(empresa.getByRole('button', { name: 'Nova atividade' }));
  expect(botao.y + botao.height / 2).toBeGreaterThanOrEqual(titulo.y - 12);
  expect(botao.y + botao.height / 2).toBeLessThanOrEqual(titulo.y + titulo.height + 12);
  expect(botao.x).toBeGreaterThan(titulo.x);
});

test('desligar uma padrão grava só o ligado e ela continua na lista', async ({ page }) => {
  const falso = await abrir(page);
  const ferias = cartao(page, 'Padrão do Pulse').getByRole('switch', { name: 'Férias ativa' });
  await expect(ferias).toBeChecked();
  await ferias.click();
  await expect(ferias).not.toBeChecked();

  const gravacao = falso.gravacoes.find((g) => g.tabela === RecursoDoPostgrest.ACTIVITY_TYPES && g.metodo === MetodoHttp.PATCH);
  expect(gravacao?.url).toContain('id=eq.at-fer');
  expect(Object.keys(gravacao?.corpo as object).sort()).toEqual(['is_active', 'updated_at']);
  expect(falso.conta.activity_types.find((a) => a.id === 'at-fer')).toMatchObject({ is_active: false, name: 'Férias' });
});

test('"+ Nova atividade" cria uma atividade da empresa', async ({ page }) => {
  const falso = await abrir(page);
  await page.getByRole('button', { name: 'Nova atividade' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Nova atividade' });
  await dialogo.getByLabel('Nome*').fill('Treinamento');
  await dialogo.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Administrativo' }).click();
  await dialogo.getByRole('button', { name: 'Criar' }).click();

  await expect(dialogo).toBeHidden();
  await expect(cartao(page, 'Da empresa').getByText('Treinamento')).toBeVisible();
  await expect(cartao(page, 'Padrão do Pulse').getByText('Treinamento')).toHaveCount(0);
  const gravacao = falso.gravacoes.find((g) => g.tabela === RecursoDoPostgrest.ACTIVITY_TYPES && g.metodo === MetodoHttp.POST);
  expect(gravacao?.corpo).toEqual([expect.objectContaining({ name: 'Treinamento', cost_center_id: 'cc-adm', applies_to_all: true })]);
  expect(gravacao?.corpo).not.toEqual([expect.objectContaining({ atividade_padrao: expect.anything() })]);
});
