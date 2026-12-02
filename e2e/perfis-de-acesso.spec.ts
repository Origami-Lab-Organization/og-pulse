import { expect, test, type Page } from '@playwright/test';
import { EU, ligarSupabaseFalso, TENANT } from './fakes/supabaseFalso';

/**
 * US-0075 — Perfis de acesso: ver e trocar quem tem cada perfil, no navegador de verdade.
 * O Supabase é o falso de `fakes/supabaseFalso.ts`: sessão fictícia de admin, nada sai da máquina.
 */

/** Onde as ações da página estão: desde 02/12/2026, à direita da linha das abas (não mais no topo). */
const acoes = (page: Page) => page.locator('#pulse-acoes-da-pagina');
const aba = (page: Page, nome: string) => page.getByRole('tab', { name: nome });
const linha = (page: Page, nome: string) => page.getByRole('row').filter({ has: page.getByRole('cell', { name: nome, exact: false }) });

async function escolher(page: Page, rotulo: string, opcao: string) {
  await page.getByRole('combobox', { name: rotulo }).click();
  await page.getByRole('option', { name: opcao, exact: true }).click();
}

async function abrirPerfis(page: Page, busca = '') {
  await page.goto(`/configuracoes/perfis${busca}`);
  await expect(page.getByRole('heading', { name: 'Perfis de acesso' })).toBeVisible();
}

/** O botão está na linha das abas (o centro dele cai na altura delas) e à direita da última aba. */
async function naLinhaDasAbas(page: Page, nome: string) {
  const abas = (await page.getByRole('tablist', { name: 'Visão dos perfis' }).boundingBox())!;
  const botao = (await page.getByRole('button', { name: nome, exact: true }).boundingBox())!;
  const centro = botao.y + botao.height / 2;
  expect(centro).toBeGreaterThanOrEqual(abas.y);
  expect(centro).toBeLessThanOrEqual(abas.y + abas.height);
  expect(botao.x).toBeGreaterThanOrEqual(abas.x + abas.width);
}

test('abre em Pessoas, com o perfil de cada pessoa e os selos', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await abrirPerfis(page);

  await expect(aba(page, 'Pessoas')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Pessoas', exact: true })).toBeVisible();
  // Padrão de 02/12/2026: o topo fica só com o título; as ações vão à direita da linha das abas.
  await expect(page.getByRole('banner').getByRole('button', { name: 'Salvar' })).toHaveCount(0);
  await expect(page.locator('#pulse-acoes-da-pagina')).toHaveCount(1);
  await naLinhaDasAbas(page, 'Salvar');
  await expect(acoes(page).getByRole('tab')).toHaveCount(0);
  await expect(acoes(page).getByRole('searchbox')).toHaveCount(0);
  await expect(acoes(page).getByRole('combobox')).toHaveCount(0);
  // Busca e filtros na mesma altura (h-9), abaixo da linha das abas.
  const alturas = await Promise.all(
    [page.getByRole('searchbox', { name: 'Buscar pessoa' }), page.getByRole('combobox', { name: 'Filtrar por situação' }), page.getByRole('combobox', { name: 'Filtrar por perfil' })].map(
      async (controle) => (await controle.boundingBox())?.height,
    ),
  );
  expect(alturas).toEqual([36, 36, 36]);
  const abas = await page.getByRole('tablist', { name: 'Visão dos perfis' }).boundingBox();
  const busca = await page.getByRole('searchbox', { name: 'Buscar pessoa' }).boundingBox();
  expect(busca!.y).toBeGreaterThanOrEqual(abas!.y + abas!.height);
  await expect(page.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveText('Admin');
  await expect(page.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).toHaveText('Gerente');
  await expect(linha(page, 'Elisa Prado').getByText('Convite pendente')).toBeVisible();
  await expect(linha(page, 'Bruno Lima').getByRole('link', { name: 'Ver margem · até 06/12' })).toBeVisible();
  await expect(acoes(page).getByRole('button', { name: 'Salvar' })).toBeDisabled();
});

test('o super-admin e a própria pessoa aparecem travados', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await abrirPerfis(page);

  await expect(page.getByRole('combobox', { name: 'Perfil de Marina Alves' })).toBeDisabled();
  await expect(linha(page, 'Marina Alves').getByText('Super-admin')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Seu perfil' })).toBeDisabled();
  await expect(linha(page, 'Rafael Costa').getByText('Você')).toBeVisible();
});

test('abre só com os ativos; desligados aparecem quando pedidos', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await abrirPerfis(page);
  await expect(page.getByRole('combobox', { name: 'Perfil de Elisa Prado' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Perfil de Sofia Mendes' })).toHaveCount(0);

  await escolher(page, 'Filtrar por situação', 'Desligados');
  await expect(page.getByRole('combobox', { name: /^Perfil de / })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Perfil de Sofia Mendes' })).toBeVisible();
  await expect(page.getByText('Desligado', { exact: true })).toBeVisible();
});

test('filtra por perfil, com o filtro na URL', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await abrirPerfis(page);

  await escolher(page, 'Filtrar por perfil', 'Gerente');
  await expect(page).toHaveURL(/\/configuracoes\/perfis\?perfil=gp$/);
  await expect(page.getByRole('combobox', { name: /^Perfil de / })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Buscar pessoa' }).fill('carla');
  await expect(page.getByText('Nenhuma pessoa')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('searchbox', { name: 'Buscar pessoa' })).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Perfil de Lucas Martins' })).toBeVisible();
});

test('troca um perfil e salva: o upsert vai com a pessoa, a conta e quem trocou', async ({ page }) => {
  const { gravacoes } = await ligarSupabaseFalso(page);
  await abrirPerfis(page);

  await escolher(page, 'Perfil de Carla Souza', 'Gerente');
  await expect(linha(page, 'Carla Souza')).toHaveAttribute('data-alterada', 'true');
  await expect(acoes(page).getByRole('button', { name: 'Descartar' })).toBeVisible();
  // Com alteração pendente, as abas travam e Salvar e Descartar ficam à direita delas, na mesma linha.
  await expect(aba(page, 'Capacidades')).toBeDisabled();
  await naLinhaDasAbas(page, 'Descartar');
  await naLinhaDasAbas(page, 'Salvar');

  const pedido = page.waitForRequest((r) => r.url().includes('/rest/v1/user_tenant_roles') && r.method() === 'POST');
  await acoes(page).getByRole('button', { name: 'Salvar' }).click();
  const req = await pedido;

  expect(new URL(req.url()).searchParams.get('on_conflict')).toBe('user_id,tenant_id');
  expect(req.headers()['prefer']).toContain('resolution=merge-duplicates');
  expect(req.postDataJSON()).toMatchObject({ user_id: 'auth-carla', tenant_id: TENANT, role_id: 'gp', updated_by: EU });
  await expect(page.getByText('Perfil atualizado', { exact: true }).first()).toBeVisible();
  await expect(linha(page, 'Carla Souza')).not.toHaveAttribute('data-alterada', 'true');
  await expect(page.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveText('Gerente');
  await expect(acoes(page).getByRole('button', { name: 'Salvar' })).toBeDisabled();
  expect(gravacoes.filter((g) => g.tabela === 'user_tenant_roles')).toHaveLength(1);
});

test('falha parcial: a recusada fica marcada com o motivo, a outra grava', async ({ page }) => {
  await ligarSupabaseFalso(page, { recusar: ['auth-lucas'] });
  await abrirPerfis(page);

  await escolher(page, 'Perfil de Carla Souza', 'Colaborador');
  await escolher(page, 'Perfil de Lucas Martins', 'DP');
  await acoes(page).getByRole('button', { name: 'Salvar' }).click();

  // O toast aparece no aviso visual e na região viva para leitor de tela.
  await expect(page.getByText('O perfil de Lucas Martins não mudou').first()).toBeVisible();
  await expect(linha(page, 'Lucas Martins')).toHaveAttribute('data-alterada', 'true');
  await expect(linha(page, 'Lucas Martins').getByText(/Você não tem permissão para esta alteração/)).toBeVisible();
  await expect(linha(page, 'Carla Souza')).not.toHaveAttribute('data-alterada', 'true');
  await expect(page.getByRole('combobox', { name: 'Perfil de Carla Souza' })).toHaveText('Colaborador');
});

test('Capacidades → "N pessoas" abre Pessoas filtrada; o voltar do navegador volta a Capacidades', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await abrirPerfis(page);

  await aba(page, 'Capacidades').click();
  await expect(page).toHaveURL(/\?aba=capacidades$/);
  await expect(page.getByRole('heading', { name: 'Capacidades por perfil' })).toBeVisible();
  await naLinhaDasAbas(page, 'Novo perfil');

  await page.getByRole('link', { name: '1 pessoa com o perfil Gerente' }).click();
  await expect(page).toHaveURL(/\?perfil=gp$/);
  await expect(aba(page, 'Pessoas')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'Filtrar por perfil' })).toHaveText('Gerente');
  await expect(page.getByRole('combobox', { name: /^Perfil de / })).toHaveCount(1);

  await page.goBack();
  await expect(page).toHaveURL(/\?aba=capacidades$/);
  await expect(page.getByRole('heading', { name: 'Capacidades por perfil' })).toBeVisible();
});
