import { expect, test } from '@playwright/test';
import { CNPJ_DA_MATRIZ, GP, OPORTUNIDADE, PARCELAS_DO_ORCAMENTO, PROJETO_DO_GANHO } from './fakes/propostaFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { Gravacao } from './fakes/tipos';

/**
 * US-0093 — Proposta → Ganho → projeto. O comercial (sem `projeto:editar` nem `financeiro:editar`)
 * registra o Ganho: o diálogo mostra o valor do contrato e as parcelas do orçamento (valor fixo,
 * datas editáveis), pede o GP e o CNPJ de faturamento (já com o da matriz), e uma chamada só cria
 * o Ganho e o projeto em Planejamento. A ficha passa a levar ao projeto, sem a oferta antiga de
 * "Criar projeto". No Supabase falso, a função muda a conta fictícia como o banco.
 */

const COMERCIAL = ['prospeccao:ler', 'prospeccao:editar', 'orcamento:ler', 'orcamento:editar', 'orcamento:registrar-resposta'];

const chamadas = (gravacoes: Gravacao[], funcao: string) => gravacoes.filter((g) => g.tabela === `rpc/${funcao}`).map((g) => g.corpo);

test('o Ganho cria o projeto com o GP, as datas confirmadas e o CNPJ de faturamento', async ({ page }) => {
  const { conta, gravacoes } = await ligarSupabaseFalso(page, { capacidades: COMERCIAL, proposta: true });
  await page.goto(`/comercial/oportunidades?oportunidade=${OPORTUNIDADE}`);
  const ficha = page.getByRole('dialog', { name: 'Acme Indústria' });

  // Até Proposta, o caminho da US-0092.
  await ficha.getByRole('button', { name: 'Proposta' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Marcar como enviado' }).click();
  await expect(page.getByText('Agora em Proposta.', { exact: true })).toBeVisible();

  // Cenário 2: o diálogo do Ganho confirma o projeto.
  await ficha.getByRole('button', { name: 'Marcar ganho' }).click();
  const ganho = page.getByRole('dialog', { name: 'Registrar ganho' });
  await expect(ganho.getByLabel('Valor do contrato')).toBeDisabled();
  await expect(ganho.getByRole('cell', { name: 'R$ 6.172,83' })).toBeVisible();
  await expect(ganho.getByRole('cell', { name: 'R$ 6.172,84' })).toBeVisible();
  await expect(ganho.getByRole('spinbutton')).toHaveCount(0);
  await expect(ganho.getByLabel('Vencimento da parcela 1')).toHaveValue(PARCELAS_DO_ORCAMENTO[0].vencimento);
  await expect(ganho.getByLabel('CNPJ de faturamento')).toHaveValue('93.009.300/0001-12');

  const registrar = ganho.getByRole('button', { name: 'Registrar ganho' });
  await expect(registrar).toBeDisabled();
  await ganho.getByRole('combobox', { name: 'GP do projeto' }).click();
  await page.getByRole('option', { name: GP.nome }).click();
  await ganho.getByLabel('Vencimento da parcela 1').fill('2027-01-15');
  await ganho.getByRole('checkbox', { name: 'Confirmado com o cliente' }).check();

  // Cenário 1: um passo só.
  await registrar.click();
  await expect(page.getByText('Ganho registrado e projeto criado', { exact: true })).toBeVisible();
  await expect(ficha.getByRole('link', { name: /Portal da Acme/ })).toHaveAttribute('href', `/projects/${PROJETO_DO_GANHO}`);
  await expect(page.getByRole('dialog', { name: 'Ganho registrado' })).toHaveCount(0);

  expect(chamadas(gravacoes, 'registrar_ganho_com_projeto')).toEqual([
    {
      p_prospect_id: OPORTUNIDADE,
      p_won_on: expect.any(String),
      p_gp_id: GP.id,
      p_parcelas: [
        { vencimento: '2027-01-15', emissao: PARCELAS_DO_ORCAMENTO[0].emissao },
        { vencimento: PARCELAS_DO_ORCAMENTO[1].vencimento, emissao: PARCELAS_DO_ORCAMENTO[1].emissao },
      ],
      p_budget_id: 'orc-proposta',
      p_cnpj: CNPJ_DA_MATRIZ,
      p_cnpj_confirmado: true,
      p_service_id: null,
    },
  ]);
  // O comercial não grava o projeto pela API: só a função do banco.
  expect(gravacoes.filter((g) => ['projects', 'project_installments', 'project_financials'].includes(g.tabela))).toEqual([]);

  const tabelas = conta as unknown as Record<string, Record<string, unknown>[]>;
  expect(tabelas.prospects[0]).toMatchObject({ stage: 'ganho' });
  expect(tabelas.budgets[0]).toMatchObject({ status: 'approved' });
  expect(tabelas.projects[0]).toMatchObject({ status: 'planning', manager_id: GP.id, nasceu_do_ganho: true });
});
