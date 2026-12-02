import { expect, test, type Locator, type Page } from '@playwright/test';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import { MetodoHttp, RecursoDoPostgrest } from './fakes/tipos';

/**
 * US-0079 — Configurações › Atividades internas em duas abas, como Perfis de acesso (Victor,
 * 02/12/2026): "Padrão do Pulse" (as 5, ligam e desligam, sem excluir) e "Da empresa". O
 * "+ Nova atividade" fica à direita da linha das abas, nas duas; criar leva à aba "Da empresa".
 */

const painel = (page: Page): Locator => page.getByRole('tabpanel');

async function caixa(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function abrir(page: Page, endereco = '/configuracoes/atividades') {
  const falso = await ligarSupabaseFalso(page);
  await page.goto(endereco);
  await expect(page.getByRole('tab', { name: 'Padrão do Pulse' })).toBeVisible();
  return falso;
}

test('duas abas: Padrão do Pulse | Da empresa, na URL, e o "+ Nova atividade" à direita da linha das abas', async ({ page }) => {
  await abrir(page);
  await expect(page.getByRole('tab')).toHaveText(['Padrão do Pulse', 'Da empresa']);
  await expect(page.getByRole('tab', { name: 'Padrão do Pulse' })).toHaveAttribute('aria-selected', 'true');
  for (const nome of ['Administrativo', 'Comercial', 'Marketing', 'Atestado médico', 'Férias']) {
    await expect(painel(page).getByRole('switch', { name: `${nome} ativa` })).toBeVisible();
  }
  await expect(painel(page).getByRole('button', { name: /^Excluir/ })).toHaveCount(0);
  // A aba já diz o que é: o cartão não repete o título.
  await expect(page.getByRole('heading', { name: 'Padrão do Pulse' })).toHaveCount(0);

  // "+ Nova atividade" na linha das abas, à direita delas, um só.
  const novo = page.getByRole('button', { name: 'Nova atividade' });
  await expect(novo).toHaveCount(1);
  const abas = await caixa(page.getByRole('tablist'));
  const botao = await caixa(novo);
  expect(botao.x).toBeGreaterThan(abas.x + abas.width);
  expect(botao.y + botao.height / 2).toBeGreaterThanOrEqual(abas.y - 12);
  expect(botao.y + botao.height / 2).toBeLessThanOrEqual(abas.y + abas.height + 12);

  await page.getByRole('tab', { name: 'Da empresa' }).click();
  await expect(page).toHaveURL(/\?aba=empresa$/);
  await expect(painel(page).getByRole('button', { name: 'Excluir Hackathon' })).toBeVisible();
  await expect(novo).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('tab', { name: 'Padrão do Pulse' })).toHaveAttribute('aria-selected', 'true');
  await expect(painel(page).getByRole('switch', { name: 'Férias ativa' })).toBeVisible();
});

test('desligar uma padrão grava só o ligado e ela continua na lista', async ({ page }) => {
  const falso = await abrir(page);
  const ferias = painel(page).getByRole('switch', { name: 'Férias ativa' });
  await expect(ferias).toBeChecked();
  await ferias.click();
  await expect(ferias).not.toBeChecked();

  const gravacao = falso.gravacoes.find((g) => g.tabela === RecursoDoPostgrest.ACTIVITY_TYPES && g.metodo === MetodoHttp.PATCH);
  expect(gravacao?.url).toContain('id=eq.at-fer');
  expect(Object.keys(gravacao?.corpo as object).sort()).toEqual(['is_active', 'updated_at']);
  expect(falso.conta.activity_types.find((a) => a.id === 'at-fer')).toMatchObject({ is_active: false, name: 'Férias' });
});

test('"+ Nova atividade" na aba Padrão do Pulse cria uma da empresa e leva à aba Da empresa', async ({ page }) => {
  const falso = await abrir(page);
  await page.getByRole('button', { name: 'Nova atividade' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Nova atividade' });
  await dialogo.getByLabel('Nome*').fill('Treinamento');
  await dialogo.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Administrativo' }).click();
  await dialogo.getByRole('button', { name: 'Criar' }).click();

  await expect(dialogo).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Da empresa' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\?aba=empresa$/);
  await expect(painel(page).getByText('Treinamento')).toBeVisible();
  await page.getByRole('tab', { name: 'Padrão do Pulse' }).click();
  await expect(painel(page).getByText('Treinamento')).toHaveCount(0);
  const gravacao = falso.gravacoes.find((g) => g.tabela === RecursoDoPostgrest.ACTIVITY_TYPES && g.metodo === MetodoHttp.POST);
  expect(gravacao?.corpo).toEqual([expect.objectContaining({ name: 'Treinamento', cost_center_id: 'cc-adm', applies_to_all: true })]);
  expect(gravacao?.corpo).not.toEqual([expect.objectContaining({ atividade_padrao: expect.anything() })]);
});
