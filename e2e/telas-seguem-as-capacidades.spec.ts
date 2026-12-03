import { expect, test, type Page, type Request } from '@playwright/test';
import { EU, PROJETO_EM_EXECUCAO, ligarSupabaseFalso } from './fakes/supabaseFalso';
import { MetodoHttp } from './fakes/tipos';

/**
 * US-0087 — a tela do projeto segue `financeiro:ler`, ponta a ponta no Supabase falso: o Lucas (GP
 * do Compete Minas) sem a capacidade não vê Custos, Financeiro, o olho nem valor; com ela, vê tudo e
 * a forma de pagamento vem da view `projects_condicoes_comerciais`. Em nenhum dos dois casos a tela
 * pede `projects` com `*` ou com as condições comerciais (que o banco não entrega mais na tabela).
 * E o financeiro (`conciliacao:receber`), sem gerir o projeto, registra o recebimento da parcela.
 */

const LUCAS = 'auth-lucas';

function gravarChamadas(page: Page): Request[] {
  const chamadas: Request[] = [];
  page.on('request', (req) => {
    if (req.url().includes('supabase.test/rest/')) chamadas.push(req);
  });
  return chamadas;
}

/** Nenhuma leitura de `projects` com `*` nem com as três colunas comerciais. */
function conferirLeiturasDeProjects(chamadas: Request[]) {
  const leituras = chamadas
    .map((c) => new URL(c.url()))
    .filter((u) => u.pathname.endsWith('/rest/v1/projects'))
    .map((u) => u.searchParams.get('select') ?? '*');
  expect(leituras.length).toBeGreaterThan(0);
  expect(leituras.filter((s) => s.trim().startsWith('*') || /success_fee_percent|installments_count|payment_method/.test(s))).toEqual([]);
}

async function abrirComo(page: Page, usuario: string, capacidades: string[]) {
  const chamadas = gravarChamadas(page);
  await ligarSupabaseFalso(page, { usuario, capacidades });
  await page.goto(`/projects/${PROJETO_EM_EXECUCAO}`);
  await expect(page.getByRole('heading', { name: 'Compete Minas' })).toBeVisible();
  return chamadas;
}

test('GP sem financeiro:ler: sem Custos, Financeiro, olho e cartões de valor', async ({ page }) => {
  const chamadas = await abrirComo(page, LUCAS, ['projeto:editar', 'portfolio:ler', 'timesheet-proprio:apontar']);

  await expect(page.getByRole('tab', { name: 'Visão Geral' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Equipe' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Custos' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Financeiro' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /ocultar valores/i })).toHaveCount(0);
  await expect(page.getByText('Aumentar a competitividade de 40 empresas mineiras.')).toBeVisible();
  await expect(page.getByText('Informações Financeiras')).toHaveCount(0);
  await expect(page.getByText('Forma de Pagamento')).toHaveCount(0);
  await expect(page.locator('main').last()).not.toContainText('R$');

  await page.goto(`/projects/${PROJETO_EM_EXECUCAO}?tab=financial`);
  await expect(page.getByRole('tab', { name: 'Visão Geral' })).toHaveAttribute('aria-selected', 'true');

  conferirLeiturasDeProjects(chamadas);
});

test('com financeiro:ler: Custos, Financeiro, olho e a forma de pagamento pela view', async ({ page }) => {
  const chamadas = await abrirComo(page, EU, ['projeto:editar', 'projeto:gerir-qualquer', 'pessoa:editar-papel', 'financeiro:ler', 'portfolio:ler']);

  await expect(page.getByRole('tab', { name: 'Custos' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Financeiro' })).toBeVisible();
  await expect(page.getByRole('button', { name: /ocultar valores/i })).toBeVisible();
  await expect(page.getByText('Informações Financeiras')).toBeVisible();
  await expect(page.getByText('Forma de Pagamento')).toBeVisible();
  await expect(page.getByText(/4 parcelas/)).toBeVisible();

  const daView = chamadas.filter((c) => new URL(c.url()).pathname.endsWith('/rest/v1/projects_condicoes_comerciais'));
  expect(daView.length).toBeGreaterThan(0);
  conferirLeiturasDeProjects(chamadas);
});

test('o financeiro, sem gerir o projeto, registra o recebimento da parcela e não cria nem apaga', async ({ page }) => {
  // A Carla não gere o Compete Minas (o GP é o Lucas): lê o financeiro e confere o contas a receber.
  const { gravacoes } = await ligarSupabaseFalso(page, {
    usuario: 'auth-carla',
    capacidades: ['financeiro:ler', 'financeiro:editar', 'conciliacao:receber'],
  });
  await page.goto(`/projects/${PROJETO_EM_EXECUCAO}?tab=financial`);
  await expect(page.getByRole('tab', { name: 'Financeiro' })).toHaveAttribute('aria-selected', 'true');

  await expect(page.getByRole('button', { name: /Marcar NF emitida/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nova parcela/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Gerar automaticamente/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Excluir parcela' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toHaveCount(0);

  await page.getByRole('button', { name: /Registrar recebimento/ }).click();
  await expect.poll(() => gravacoes.filter((g) => g.tabela === 'project_installments').length).toBe(1);
  const [registro] = gravacoes.filter((g) => g.tabela === 'project_installments');
  expect(registro.metodo).toBe(MetodoHttp.PATCH);
  expect(registro.url).toContain('id=eq.parc-2');
  expect(Object.keys(registro.corpo as object).sort()).toEqual(['payment_date', 'status']);
  expect(gravacoes.filter((g) => g.tabela === 'projects')).toEqual([]);
});
