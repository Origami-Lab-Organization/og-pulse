import { expect, test, type Page, type Request } from '@playwright/test';
import { PROJETO_EM_EXECUCAO, ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * US-0089 — o Portfólio para todos, ponta a ponta no Supabase falso: o Bruno (Colaborador, com
 * `projeto:ler` e sem `portfolio:ler` nem `financeiro:ler`) abre Projetos › Portfólio e vê só os
 * dois projetos de que faz parte, sem indicadores, olho, alcance nem nenhum "R$" — e a tela não pede
 * ao banco valor, parcela, meta nem configuração financeira. "Meus Projetos" saiu do menu e o
 * endereço antigo abre o Portfólio.
 */

const BRUNO = 'auth-bruno';
const COLABORADOR = ['projeto:ler', 'timesheet-proprio:apontar', 'email-projeto:ler', 'transcricao:ler'];

const diretorio = [
  { id: 'emp-auth-lucas', nome: 'Lucas Martins', cargo: 'Gerente de projetos', foto_url: null, email: 'auth-lucas@e2e.test' },
  { id: 'emp-auth-bruno', nome: 'Bruno Lima', cargo: 'Consultor', foto_url: null, email: 'auth-bruno@e2e.test' },
];

async function entrarComoColaborador(page: Page): Promise<Request[]> {
  const chamadas: Request[] = [];
  page.on('request', (req) => {
    if (req.url().includes('supabase.test/rest/')) chamadas.push(req);
  });
  await ligarSupabaseFalso(page, {
    usuario: BRUNO,
    capacidades: COLABORADOR,
    rpcs: { get_employee_directory: diretorio, equipe_do_projeto: [], minhas_horas_nos_projetos: [] },
  });
  return chamadas;
}

const card = (page: Page, nome: string) => page.getByRole('heading', { name: nome, level: 4 });

test('o Colaborador vê no Portfólio só os projetos dele, sem nenhum R$', async ({ page }) => {
  const chamadas = await entrarComoColaborador(page);
  await page.goto('/projetos/portfolio');

  await expect(card(page, 'Compete Minas')).toBeVisible();
  await expect(card(page, 'Plano 2027')).toBeVisible();
  await expect(page.getByText('Rota Sul')).toHaveCount(0);
  await expect(page.getByText('Lucas Martins').first()).toBeVisible();

  await expect(page.getByRole('region', { name: 'Indicadores do portfólio' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /ocultar valores/i })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Alcance' })).toHaveCount(0);
  await expect(page.getByLabel(/pendência/)).toHaveCount(0);
  await expect(page.locator('main').last()).not.toContainText('R$');

  // O menu não tem mais "Meus Projetos".
  await expect(page.getByRole('link', { name: 'Meus Projetos' })).toHaveCount(0);

  // Nada de financeiro pelo caminho do banco.
  const urls = chamadas.map((c) => decodeURIComponent(c.url()));
  expect(urls.filter((u) => /project_financials|project_installments|portfolio_goals|financial_settings/.test(u))).toEqual([]);
  expect(urls.some((u) => /rest\/v1\/projects\?.*or=\(manager_id\.eq\.emp-auth-bruno,id\.in\.\(/.test(u))).toBe(true);
});

test('o endereço antigo /my-projects abre o Portfólio, e o card abre o projeto', async ({ page }) => {
  await entrarComoColaborador(page);
  await page.goto('/my-projects');

  await expect(page).toHaveURL('/projetos/portfolio');
  await card(page, 'Compete Minas').click();
  await expect(page).toHaveURL(`/projects/${PROJETO_EM_EXECUCAO}`);
});
