import { expect, test, type Page } from '@playwright/test';
import { PROJETO } from './fakes/encerramentoFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { Gravacao } from './fakes/tipos';

/**
 * US-0095 — o GP cancela o projeto em andamento (a fase fica, a pessoa que cancelou é guardada) e só o
 * admin desfaz. No Supabase falso, cancelar_projeto e desfazer_cancelamento_do_projeto mudam a conta
 * fictícia como o banco mudaria.
 */

const GP = ['projeto:ler', 'projeto:editar', 'portfolio:ler'];
const ADMIN = [...GP, 'projeto:gerir-qualquer', 'projeto:reabrir', 'pessoa:editar-papel'];
const CANCELADO = { cancelled_at: '2026-11-20T12:00:00Z', cancelled_by: 'emp-auth-rafael', cancellation_reason: 'client_cancellation', status: 'cancelled' };

async function abrir(page: Page, capacidades: string[], projeto: Record<string, unknown> = {}) {
  const falso = await ligarSupabaseFalso(page, { capacidades, encerramento: { projeto: { end_date: '2099-12-31', ...projeto } } });
  await page.goto(`/projects/${PROJETO}`);
  await expect(page.getByRole('heading', { name: 'Portal do Cliente' })).toBeVisible();
  return falso;
}

const chamadas = (gravacoes: Gravacao[], funcao: string) => gravacoes.filter((g) => g.tabela === `rpc/${funcao}`).map((g) => g.corpo);

test('o GP marca o projeto em andamento como cancelado, com a data, o motivo e a observação', async ({ page }) => {
  const { gravacoes, conta } = await abrir(page, GP);

  await page.getByRole('button', { name: 'Ações do projeto' }).click();
  await page.getByRole('menuitem', { name: 'Marcar como cancelado' }).click();

  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText('Marcar “Portal do Cliente” como cancelado?');
  const hoje = new Date().toLocaleDateString('sv-SE');
  await expect(dialogo.getByLabel('Data do cancelamento *')).toHaveValue(hoje);
  await expect(dialogo.getByRole('button', { name: 'Marcar como cancelado' })).toBeDisabled();
  await dialogo.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Cancelamento pelo cliente' }).click();
  await dialogo.getByLabel('Observação').fill('Cliente encerrou o contrato.');
  await dialogo.getByRole('button', { name: 'Marcar como cancelado' }).click();

  await expect(page).toHaveURL(/\/projetos\/portfolio/);
  expect(chamadas(gravacoes, 'cancelar_projeto')).toEqual([
    { p_project_id: PROJETO, p_data: hoje, p_motivo: 'client_cancellation', p_observacao: 'Cliente encerrou o contrato.' },
  ]);
  // A fase fica: Cancelado é marca.
  expect(conta.projects?.find((p) => p.id === PROJETO)).toMatchObject({ portfolio_stage: 'value_delivery', cancellation_reason: 'client_cancellation' });
});

test('o cancelado abre em leitura para o GP, com a faixa Cancelado e sem Desfazer', async ({ page }) => {
  await abrir(page, GP, CANCELADO);

  await expect(page.getByText('Motivo: Cancelamento pelo cliente')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Desfazer cancelamento' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Concluir projeto' })).toHaveCount(0);
});

test('o admin desfaz o cancelamento e o projeto volta à fase em que estava', async ({ page }) => {
  const { gravacoes, conta } = await abrir(page, ADMIN, CANCELADO);

  await page.getByRole('button', { name: 'Desfazer cancelamento' }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText('O projeto volta a Entrega de Valor.');
  await dialogo.getByRole('button', { name: 'Desfazer cancelamento' }).click();

  await expect(page.getByText('Motivo: Cancelamento pelo cliente')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Desfazer cancelamento' })).toHaveCount(0);
  expect(chamadas(gravacoes, 'desfazer_cancelamento_do_projeto')).toEqual([{ p_project_id: PROJETO }]);
  expect(conta.projects?.find((p) => p.id === PROJETO)).toMatchObject({ portfolio_stage: 'value_delivery', cancelled_at: null });
});
