import { expect, test, type Page } from '@playwright/test';
import { PROJETO } from './fakes/encerramentoFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { CenarioDoEncerramento, Gravacao } from './fakes/tipos';

/**
 * US-0043 — encerrar o projeto decidindo a renovação e entregando os resultados. O GP de um projeto
 * da linha Projetos em Encerramento decide a renovação, entrega os três itens e conclui, no projeto;
 * o admin reabre. No Supabase falso, as funções do banco mudam a conta fictícia como o banco mudaria.
 */

const GP = ['projeto:editar', 'portfolio:ler'];
const ADMIN = [...GP, 'projeto:gerir-qualquer', 'projeto:reabrir', 'pessoa:editar-papel'];

async function abrir(page: Page, capacidades: string[], cenario: CenarioDoEncerramento = {}) {
  const falso = await ligarSupabaseFalso(page, { capacidades, encerramento: cenario });
  await page.goto(`/projects/${PROJETO}`);
  await expect(page.getByRole('heading', { name: 'Portal do Cliente' })).toBeVisible();
  return falso;
}

const faseAtual = (page: Page) => page.getByRole('list', { name: 'Fases do projeto' }).locator('[aria-current="step"]');
const chamadas = (gravacoes: Gravacao[], funcao: string) => gravacoes.filter((g) => g.tabela === `rpc/${funcao}`).map((g) => g.corpo);

test('GP decide a renovação, entrega os três itens e conclui no projeto', async ({ page }) => {
  const { gravacoes } = await abrir(page, GP);
  await expect(faseAtual(page)).toHaveText('Encerramento');
  await expect(page.getByRole('list', { name: 'Fases do projeto' }).getByRole('listitem')).toHaveText([
    'Planejamento', 'Entrega de Valor', 'Encerramento', 'Concluído',
  ]);

  // Pendências no topo da Visão Geral, no formato do sino (US-0037).
  const pendencias = page.getByRole('region', { name: 'Pendências e decisões' });
  await expect(pendencias).toContainText('Decidir a renovação: o projeto termina em');
  await expect(pendencias).toContainText('Entregáveis de encerramento até');

  // Concluir travado, com o aviso do que falta.
  const concluir = page.getByRole('button', { name: 'Concluir projeto' });
  await expect(concluir).toBeDisabled();
  await expect(concluir).toHaveAccessibleDescription(/Para concluir, falta: Apresentação dos resultados/);

  // Cenário 4: abrir a Oportunidade de renovação.
  await page.getByRole('button', { name: 'Abrir Oportunidade de renovação' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abrir Oportunidade' }).click();
  await expect(page.getByText('Oportunidade de renovação aberta')).toBeVisible();
  await expect(page.getByText(/^Em \d{2}\/\d{2}\/\d{4}, por Rafael Costa$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar que encerra' })).toHaveCount(0);
  await expect(pendencias).not.toContainText('Decidir a renovação');
  expect(chamadas(gravacoes, 'decidir_renovacao')).toEqual([{ p_project_id: PROJETO, p_decisao: 'renovacao' }]);

  // Cenário 8: os resultados pela confirmação do GP.
  const entregaveis = page.getByRole('region', { name: 'Entregáveis de encerramento' });
  await expect(entregaveis).toContainText('Entregáveis de encerramento · 0 de 3');
  await entregaveis.getByRole('button', { name: 'Confirmar resultados' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(entregaveis).toContainText('Confirmado por Rafael Costa em');
  await expect(entregaveis).toContainText('1 de 3');

  // Cenário 9: value book e case pelo arquivo, nos arquivos do Pulse (sem pasta do OneDrive).
  await entregaveis.getByLabel('Arquivo do value book do projeto').setInputFiles({ name: 'value-book-portal.pdf', mimeType: 'application/pdf', buffer: Buffer.from('vb') });
  await expect(entregaveis).toContainText('value-book-portal.pdf');
  await entregaveis.getByLabel('Arquivo do case interno do projeto').setInputFiles({ name: 'case-portal.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('case') });
  await expect(entregaveis).toContainText('case-portal.docx');
  await expect(entregaveis).toContainText('3 de 3');
  expect(chamadas(gravacoes, 'registrar_entregavel_de_arquivo').map((c) => (c as Record<string, unknown>).p_tipo)).toEqual(['value_book', 'case']);
  expect(gravacoes.filter((g) => g.tabela === 'project_files' && g.metodo === 'POST')).toHaveLength(2);
  await expect(pendencias).not.toContainText('Entregáveis de encerramento');

  // Cenário 11: concluir com a data de hoje sugerida.
  await expect(concluir).toBeEnabled();
  await concluir.click();
  const dialogo = page.getByRole('alertdialog');
  const hoje = new Date().toLocaleDateString('sv-SE');
  await expect(dialogo.getByLabel('Data de conclusão')).toHaveValue(hoje);
  await dialogo.getByRole('button', { name: 'Concluir projeto' }).click();
  await expect(faseAtual(page)).toHaveText('Concluído');
  expect(chamadas(gravacoes, 'concluir_projeto')).toEqual([{ p_project_id: PROJETO, p_data: hoje }]);

  // Depois de concluído, só o admin edita e reabre.
  await expect(page.getByText('Este projeto está concluído. Apenas administradores podem realizar alterações.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reabrir projeto' })).toHaveCount(0);
});

test('GP confirma que o projeto encerra: nenhuma Oportunidade é aberta', async ({ page }) => {
  const { gravacoes } = await abrir(page, GP);
  await page.getByRole('button', { name: 'Confirmar que encerra' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar que encerra' }).click();
  await expect(page.getByText('Encerramento confirmado')).toBeVisible();
  expect(chamadas(gravacoes, 'decidir_renovacao')).toEqual([{ p_project_id: PROJETO, p_decisao: 'encerra' }]);
});

test('admin reabre o projeto concluído, que volta ao Encerramento', async ({ page }) => {
  const { gravacoes } = await abrir(page, ADMIN, {
    projeto: { portfolio_stage: 'completed', status: 'completed', completed_date: '2026-11-30', end_date: '2027-06-30' },
  });
  await expect(faseAtual(page)).toHaveText('Concluído');
  await page.getByRole('button', { name: 'Reabrir projeto' }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo).toContainText('O projeto volta ao Encerramento, sem a data de conclusão.');
  await dialogo.getByRole('button', { name: 'Reabrir projeto' }).click();
  await expect(faseAtual(page)).toHaveText('Encerramento');
  expect(chamadas(gravacoes, 'reabrir_projeto')).toEqual([{ p_project_id: PROJETO }]);
});
