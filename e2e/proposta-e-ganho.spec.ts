import { expect, test, type Locator } from '@playwright/test';
import { GP, OPORTUNIDADE, VALOR_DO_ORCAMENTO } from './fakes/propostaFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { Gravacao } from './fakes/tipos';

/**
 * US-0092 — Qualificada → Proposta → Ganho pela ficha da Oportunidade. Com o orçamento em
 * Rascunho, ir para Proposta pergunta se ele já foi enviado ao cliente; confirmando, ele vira
 * Enviado e o banco leva a Oportunidade. O Ganho aceita o orçamento enviado e leva o valor dele,
 * sem valor digitado: com um Enviado só, o diálogo mostra as condições dele para conferir, e o
 * Ganho manda o orçamento aceito (`p_budget_id`). No Supabase falso, as funções mudam a conta
 * fictícia como os gatilhos.
 */

const COMERCIAL = ['prospeccao:ler', 'prospeccao:editar', 'orcamento:ler', 'orcamento:editar', 'orcamento:registrar-resposta'];

/** A etapa no selo do cabeçalho da ficha (o primeiro texto com o nome dela). */
const etapa = (ficha: Locator, nome: string) => ficha.getByText(nome, { exact: true }).first();

const chamadas = (gravacoes: Gravacao[], funcao: string) => gravacoes.filter((g) => g.tabela === `rpc/${funcao}`).map((g) => g.corpo);

test('a Oportunidade qualificada vai para Proposta confirmando o envio e o Ganho leva o valor do orçamento', async ({ page }) => {
  const { conta, gravacoes } = await ligarSupabaseFalso(page, { capacidades: COMERCIAL, proposta: true });
  await page.goto(`/comercial/oportunidades?oportunidade=${OPORTUNIDADE}`);

  const ficha = page.getByRole('dialog', { name: 'Acme Indústria' });
  await expect(etapa(ficha, 'Oportunidade qualificada')).toBeVisible();

  // Cenário 2: só o Rascunho — a pergunta antes de mover.
  await ficha.getByRole('button', { name: 'Proposta' }).click();
  const pergunta = page.getByRole('alertdialog');
  await expect(pergunta).toContainText('O orçamento já foi enviado ao cliente?');
  await expect(pergunta).toContainText('“Portal da Acme” passa a Enviado.');
  await pergunta.getByRole('button', { name: 'Marcar como enviado' }).click();

  await expect(page.getByText('Agora em Proposta.', { exact: true })).toBeVisible();
  await expect(etapa(ficha, 'Proposta')).toBeVisible();
  expect(chamadas(gravacoes, 'enviar_orcamento')).toEqual([{ p_id: 'orc-proposta', p_validade: null }]);
  expect(chamadas(gravacoes, 'set_prospect_stage')).toEqual([]);

  // Cenário 4: o Ganho é o aceite do orçamento enviado, com o valor dele.
  await ficha.getByRole('button', { name: 'Marcar ganho' }).click();
  const ganho = page.getByRole('dialog', { name: 'Registrar ganho' });
  const valor = ganho.getByLabel('Valor do contrato');
  await expect(valor).toBeDisabled();
  await expect(valor).toHaveValue(/12\.345,67/);
  const condicoes = ganho.getByLabel('Condições do orçamento');
  await expect(condicoes).toContainText('Portal da Acme');
  await expect(condicoes).toContainText('6 meses');
  await expect(ganho.getByRole('radio')).toHaveCount(0);
  // Desde a US-0093 o Ganho cria o projeto: o GP é escolhido aqui (o resto em ganho-cria-o-projeto.spec.ts).
  await ganho.getByRole('combobox', { name: 'GP do projeto' }).click();
  await page.getByRole('option', { name: GP.nome }).click();
  await ganho.getByRole('button', { name: 'Registrar ganho' }).click();

  await expect(etapa(ficha, 'Ganho')).toBeVisible();
  await expect(ficha.getByText(/^Ganho em \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  expect(chamadas(gravacoes, 'registrar_ganho_com_projeto')).toEqual([
    expect.objectContaining({ p_prospect_id: OPORTUNIDADE, p_budget_id: 'orc-proposta', p_gp_id: GP.id }),
  ]);
  expect(chamadas(gravacoes, 'mark_prospect_won')).toEqual([]);
  const tabelas = conta as unknown as Record<string, Record<string, unknown>[]>;
  expect(tabelas.prospects[0]).toMatchObject({ stage: 'ganho', won_value: VALOR_DO_ORCAMENTO });
  expect(tabelas.budgets[0]).toMatchObject({ status: 'approved' });
});
