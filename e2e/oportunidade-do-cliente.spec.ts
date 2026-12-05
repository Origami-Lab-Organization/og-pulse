import { expect, test } from '@playwright/test';
import { PROJETO } from './fakes/encerramentoFalso';
import { fichaDaRodosafra, OPORTUNIDADE } from './fakes/prospeccaoFalso';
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

  // Cenário 3: a ficha abre logo em seguida, com o nome da extensão (o quadro tira o link depois de usado).
  await expect(page).toHaveURL(/\/comercial\/oportunidades/);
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

const COMERCIAL = ['prospeccao:ler', 'prospeccao:editar', 'orcamento:ler'];
const CNPJ = '12345678000195';
const DO_CLIENTE = 'prospect-do-cliente';
const CLIENTE = [{ relacao: 'ja_foi_cliente', projeto_id: 'p-antigo', projeto_nome: 'Portal', servico_id: 'svc-lei', fonte: 'Já foi cliente, projeto Portal' }];

test('Cenários 1, 3 e 9: cliente com Oportunidade em andamento abre outra já qualificada pela página da empresa', async ({ page }) => {
  const pedidos: Record<string, unknown>[] = [];
  const { conta } = await ligarSupabaseFalso(page, {
    capacidades: COMERCIAL,
    prospeccao: {},
    bordas: { 'empresas-receita': fichaDaRodosafra('sendo_abordada') },
    rpcs: {
      cliente_da_empresa: CLIENTE,
      abrir_oportunidade_do_cliente: (args: Record<string, unknown>) => {
        pedidos.push(args);
        const tabelas = conta as unknown as Record<string, Record<string, unknown>[]>;
        const base = tabelas.prospects.find((p) => p.id === OPORTUNIDADE)!;
        tabelas.prospects.push({ ...base, id: DO_CLIENTE, stage: 'qualificado', lever: 'expansao', title: args.p_titulo, service_id: args.p_service_id, owner_id: args.p_owner_id });
        return DO_CLIENTE;
      },
    },
  });

  await page.goto(`/comercial/empresas/${CNPJ}`);
  // Cenário 1: "Abrir Oportunidade" continua a principal; "Nova Oportunidade" ao lado, só "Já qualificada".
  await expect(page.getByRole('button', { name: 'Abrir Oportunidade' })).toBeVisible();
  await page.getByRole('button', { name: 'Nova Oportunidade' }).click();
  await expect(page.getByRole('menuitem', { name: 'Do zero' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Já qualificada' }).click();

  // Cenário 5: o serviço do projeto mais recente já vem escolhido.
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByText('Fomento › Lei do Bem')).toBeVisible();
  const budget = dialogo.getByRole('group', { name: 'Budget' });
  await budget.getByLabel('O que sabemos').fill('Verba de 80 mil aprovada');
  await budget.getByLabel('Fonte').fill('Reunião de 04/12');
  const timing = dialogo.getByRole('group', { name: 'Timing' });
  await timing.getByLabel('O que sabemos').fill('Começar em janeiro');
  await timing.getByLabel('Fonte').fill('E-mail de 05/12');
  await dialogo.getByLabel('Nome da Oportunidade').fill('Contrato novo');
  await dialogo.getByRole('button', { name: 'Abrir Oportunidade' }).click();

  // Cenários 3 e 9: a ficha abre, com a empresa no título e o serviço e o nome abaixo.
  await expect(page).toHaveURL(/\/comercial\/oportunidades/);
  const ficha = page.getByRole('dialog');
  await expect(ficha.getByRole('heading', { name: 'Rodosafra' })).toBeVisible();
  await expect(ficha.getByTitle('Nome: Contrato novo')).toBeVisible();
  await expect(ficha.getByTitle('Serviço: Fomento › Lei do Bem')).toBeVisible();
  expect(pedidos).toEqual([{
    p_company_id: 'empresa-rodosafra', p_service_id: 'svc-lei', p_owner_id: 'emp-auth-rafael', p_titulo: 'Contrato novo',
    p_budget_texto: 'Verba de 80 mil aprovada', p_budget_fonte: 'Reunião de 04/12',
    p_timing_texto: 'Começar em janeiro', p_timing_fonte: 'E-mail de 05/12',
  }]);
});

test('Cenário 1: cliente sem Oportunidade em andamento escolhe entre "Do zero" e "Já qualificada"', async ({ page }) => {
  await ligarSupabaseFalso(page, {
    capacidades: COMERCIAL,
    prospeccao: { oportunidade: { stage: 'ganho', won_on: '2026-03-01', won_value: 50000 } },
    bordas: { 'empresas-receita': fichaDaRodosafra('ja_foi_cliente') },
    rpcs: { cliente_da_empresa: CLIENTE },
  });
  await page.goto(`/comercial/empresas/${CNPJ}`);
  await page.getByRole('button', { name: 'Nova Oportunidade' }).click();
  await expect(page.getByRole('menuitem', { name: 'Do zero' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Já qualificada' })).toBeVisible();
});

test('Cenário 2: empresa que não é cliente segue para a Qualificação', async ({ page }) => {
  await ligarSupabaseFalso(page, {
    capacidades: COMERCIAL,
    prospeccao: { oportunidade: { stage: 'descartado', discard_reason: 'sem_fit' } },
    bordas: { 'empresas-receita': { ...fichaDaRodosafra('ja_foi_cliente'), relacao: null } },
    rpcs: { cliente_da_empresa: [] },
  });
  await page.goto(`/comercial/empresas/${CNPJ}`);
  await expect(page.getByRole('button', { name: 'Mover para qualificação' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova Oportunidade' })).toHaveCount(0);
});
