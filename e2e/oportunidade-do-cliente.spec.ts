import { expect, test } from '@playwright/test';
import { PROJETO } from './fakes/encerramentoFalso';
import { OPORTUNIDADE } from './fakes/prospeccaoFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * US-0101 — a extensão pelo projeto: o GP de um projeto de cliente em andamento abre a Oportunidade
 * já qualificada, com Budget e Timing confirmados; a ficha abre em seguida e o projeto mostra a
 * extensão. No Supabase falso, `abrir_extensao_do_projeto` grava a Oportunidade como o banco gravaria.
 */

const GP = ['projeto:editar', 'portfolio:ler', 'prospeccao:ler', 'prospeccao:editar'];
const NOVA = 'prospect-extensao';
const NOME = 'Extensão — Portal do Cliente';

test('Cenários 6, 3 e 7: o GP abre a extensão, a ficha abre qualificada e o projeto mostra a extensão', async ({ page }) => {
  const pedidos: Record<string, unknown>[] = [];
  const { conta } = await ligarSupabaseFalso(page, {
    capacidades: GP,
    prospeccao: {},
    encerramento: {},
    rpcs: {
      abrir_extensao_do_projeto: (args: Record<string, unknown>) => {
        pedidos.push(args);
        const tabelas = conta as unknown as Record<string, Record<string, unknown>[]>;
        const base = tabelas.prospects.find((p) => p.id === OPORTUNIDADE)!;
        tabelas.prospects.push({
          ...base, id: NOVA, stage: 'qualificado', lever: 'expansao', title: args.p_titulo, service_id: args.p_service_id,
          owner_id: args.p_owner_id, extensao_do_projeto_id: args.p_project_id,
        });
        return NOVA;
      },
    },
  });

  await page.goto(`/projects/${PROJETO}`);
  await expect(page.getByRole('heading', { name: 'Portal do Cliente' })).toBeVisible();
  await page.getByRole('button', { name: 'Nova Oportunidade' }).click();

  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Oportunidade qualificada' })).toBeVisible();
  await expect(dialogo.getByLabel('Nome da Oportunidade')).toHaveValue(NOME);
  await expect(dialogo.getByText('Projetos › Dev. de Software')).toBeVisible();

  // Cenário 4: sem B e T confirmados, não abre.
  const abrir = dialogo.getByRole('button', { name: 'Abrir Oportunidade' });
  await expect(abrir).toBeDisabled();
  const budget = dialogo.getByRole('group', { name: 'Budget' });
  await budget.getByLabel('O que sabemos').fill('Aditivo de 40 mil aprovado');
  await budget.getByLabel('Fonte').fill('Reunião de status de 03/12');
  await expect(abrir).toBeDisabled();
  const timing = dialogo.getByRole('group', { name: 'Timing' });
  await timing.getByLabel('O que sabemos').fill('Começar em março');
  await timing.getByLabel('Fonte').fill('Ata de 03/12');
  await expect(abrir).toBeEnabled();
  await abrir.click();

  // Cenário 3: a ficha abre logo em seguida, qualificada, com o nome da extensão.
  await expect(page).toHaveURL(new RegExp(`/comercial/oportunidades\\?oportunidade=${NOVA}$`));
  const ficha = page.getByRole('dialog');
  await expect(ficha.getByRole('heading', { name: 'Rodosafra' })).toBeVisible();
  await expect(ficha.getByTitle(`Nome: ${NOME}`)).toBeVisible();
  expect(pedidos).toEqual([{
    p_project_id: PROJETO, p_service_id: 'svc-portal', p_owner_id: 'emp-auth-rafael', p_titulo: NOME,
    p_budget_texto: 'Aditivo de 40 mil aprovado', p_budget_fonte: 'Reunião de status de 03/12',
    p_timing_texto: 'Começar em março', p_timing_fonte: 'Ata de 03/12',
  }]);

  // Cenário 7: o projeto mostra a extensão aberta, com a etapa e o link para a ficha.
  await page.goto(`/projects/${PROJETO}`);
  const extensoes = page.getByText('Oportunidades de extensão').locator('xpath=ancestor::div[contains(@class,"rounded")][1]');
  await expect(extensoes.getByRole('link', { name: NOME })).toHaveAttribute('href', `/comercial/oportunidades?oportunidade=${NOVA}`);
  await expect(extensoes).toContainText('Oportunidade qualificada');
});

test('Cenário 8: projeto concluído não oferece a extensão', async ({ page }) => {
  await ligarSupabaseFalso(page, { capacidades: GP, prospeccao: {}, encerramento: { projeto: { portfolio_stage: 'completed', status: 'completed' } } });
  await page.goto(`/projects/${PROJETO}`);
  await expect(page.getByRole('heading', { name: 'Portal do Cliente' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova Oportunidade' })).toHaveCount(0);
});
