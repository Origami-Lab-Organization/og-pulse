import { expect, test, type Page, type Request } from '@playwright/test';
import { PROJETO_EM_EXECUCAO, PROJETO_EM_PLANEJAMENTO, ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * US-0086 — a visão do membro, ponta a ponta no Supabase falso: o Bruno (Colaborador, sem
 * `portfolio:ler`) abre o projeto pelo Portfólio (que substituiu "Meus Projetos" na US-0089) e pelo
 * endereço `/projects/:id` e cai na mesma tela, sem custo e sem horas dos colegas — nem na tela, nem
 * nas chamadas ao banco.
 */

const BRUNO = 'auth-bruno';
const ABAS = ['Visão Geral', 'Objetivos', 'Roadmap', 'Equipe', 'Stakeholders', 'Atividades', 'Arquivos', 'E-mails', 'Reuniões'];

const equipe = [
  { employee_id: 'emp-auth-lucas', nome: 'Lucas Martins', cargo: 'Gerente de projetos', foto_url: null, papel: null, gerente: true },
  { employee_id: 'emp-auth-bruno', nome: 'Bruno Lima', cargo: 'Consultor', foto_url: null, papel: 'Consultor', gerente: false },
  { employee_id: 'emp-auth-elisa', nome: 'Elisa Prado', cargo: 'Consultora', foto_url: null, papel: 'Analista', gerente: false },
];

const minhasHoras = (args: Record<string, unknown>) =>
  ((args.p_project_ids as string[]) ?? []).map((project_id) => ({
    project_id, planejado_total: 120, lancado_total: 90, planejado_no_mes: 40, lancado_no_mes: 26,
  }));

async function entrarComoMembro(page: Page) {
  const chamadas: Request[] = [];
  page.on('request', (req) => {
    if (req.url().includes('supabase.test/rest/')) chamadas.push(req);
  });
  await ligarSupabaseFalso(page, {
    usuario: BRUNO,
    capacidades: ['projeto:ler', 'email-projeto:ler', 'transcricao:ler', 'timesheet-proprio:apontar'],
    rpcs: { equipe_do_projeto: equipe, minhas_horas_nos_projetos: minhasHoras },
  });
  return chamadas;
}

async function conferirTelaDoMembro(page: Page, chamadas: Request[]) {
  await expect(page.getByRole('heading', { name: 'Compete Minas' })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveText(ABAS);
  await expect(page.getByRole('tab', { name: 'Custos' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Financeiro' })).toHaveCount(0);
  const trilha = page.getByRole('navigation', { name: 'Trilha de navegação' });
  await expect(trilha.getByRole('link', { name: 'Portfólio' })).toHaveAttribute('href', '/projetos/portfolio');

  await expect(page.getByText('Minhas horas no projeto')).toBeVisible();
  await expect(page.getByText('40 h', { exact: true })).toBeVisible();
  await expect(page.getByText('26 h', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Equipe do projeto' }).getByRole('listitem')).toHaveText([
    'Lucas Martins · GP', 'Bruno Lima · Consultor (você)', 'Elisa Prado · Analista',
  ]);
  await expect(page.getByRole('list', { name: 'Próximos marcos' })).toContainText('Diagnóstico das 10 primeiras empresas');
  await expect(page.locator('main').last()).not.toContainText('R$');

  // Nada de custo nem de horas da equipe pelo caminho do banco.
  const urls = chamadas.map((c) => decodeURIComponent(c.url()));
  expect(urls.filter((u) => /hourly_rate|total_monthly_cost_estimated|cost_per_hour|_com_custo|project_financials|project_installments/.test(u))).toEqual([]);
  expect(urls.filter((u) => /rpc\/(get_member_planned_hours|get_member_actual_hours|get_project_actual_hours)/.test(u))).toEqual([]);
}

test('pelo Portfólio, o membro abre a tela única do projeto', async ({ page }) => {
  const chamadas = await entrarComoMembro(page);
  await page.goto('/projetos/portfolio');
  await page.getByRole('heading', { name: 'Compete Minas', level: 4 }).click();

  await expect(page).toHaveURL(`/projects/${PROJETO_EM_EXECUCAO}`);
  await conferirTelaDoMembro(page, chamadas);
});

test('pelo endereço /projects/:id e pelo link antigo /my-projects/:id, a mesma tela', async ({ page }) => {
  const chamadas = await entrarComoMembro(page);
  await page.goto(`/projects/${PROJETO_EM_EXECUCAO}`);
  await conferirTelaDoMembro(page, chamadas);

  await page.goto(`/my-projects/${PROJETO_EM_EXECUCAO}?tab=team`);
  await expect(page).toHaveURL(`/projects/${PROJETO_EM_EXECUCAO}?tab=team`);
  await expect(page.getByRole('tab', { name: 'Equipe' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('Elisa Prado');
  await expect(page.getByRole('tabpanel')).not.toContainText(/\d+\s?h/);
});

test('projeto em Planejamento abre a mesma tela, com o aviso', async ({ page }) => {
  await entrarComoMembro(page);
  await page.goto('/projetos/portfolio');
  await page.getByRole('heading', { name: 'Plano 2027', level: 4 }).click();

  await expect(page).toHaveURL(`/projects/${PROJETO_EM_PLANEJAMENTO}`);
  await expect(page.getByRole('status').filter({ hasText: 'Este projeto está sendo planejado.' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Visão Geral' })).toBeVisible();
});
