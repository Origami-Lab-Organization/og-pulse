import { expect, test, type Page } from '@playwright/test';
import { OPORTUNIDADE } from './fakes/prospeccaoFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { CenarioDaProspeccao, Gravacao } from './fakes/tipos';

/**
 * US-0091 — o serviço na Oportunidade. Qualificar abre a escolha do serviço, que já vem com o de
 * maior fit; a etapa e o serviço vão no mesmo UPDATE; a ficha passa a mostrar o serviço; a recusa do
 * banco chega como frase; com um orçamento Enviado, o serviço não troca mais.
 */

const COMERCIAL = ['prospeccao:ler', 'prospeccao:editar', 'orcamento:ler'];
const SOFTWARE = 'Projetos › Dev. de Software';
const LEI_DO_BEM = 'Fomento › Lei do Bem';

async function abrir(page: Page, cenario: CenarioDaProspeccao = {}) {
  const falso = await ligarSupabaseFalso(page, { capacidades: COMERCIAL, prospeccao: cenario });
  await page.goto(`/comercial/oportunidades?oportunidade=${OPORTUNIDADE}`);
  const ficha = page.getByRole('dialog');
  await expect(ficha.getByText('Reunião feita').first()).toBeVisible();
  return { ...falso, ficha };
}

const qualificar = (page: Page) => page.getByRole('dialog', { name: 'Oportunidade qualificada' });
const updatesDaOportunidade = (gravacoes: Gravacao[]) =>
  gravacoes.filter((g) => g.tabela === 'prospects' && g.metodo === 'PATCH').map((g) => g.corpo);
const servicoNaFicha = (page: Page) => page.getByText('Serviço', { exact: true }).locator('xpath=following-sibling::*[1]');

test('Cenários 1 e 2: qualificar com o serviço de maior fit já escolhido, num UPDATE só', async ({ page }) => {
  const { gravacoes, ficha } = await abrir(page);
  await expect(servicoNaFicha(page)).toHaveText('—');

  await ficha.getByRole('button', { name: 'Oportunidade qualificada' }).click();
  const dialogo = qualificar(page);
  await expect(dialogo.getByRole('combobox', { name: 'Serviço' })).toHaveText(SOFTWARE);
  await dialogo.getByRole('button', { name: 'Qualificar' }).click();

  await expect(dialogo).toHaveCount(0);
  expect(updatesDaOportunidade(gravacoes)).toEqual([{ stage: 'qualificado', service_id: 'svc-software' }]);
  await expect(servicoNaFicha(page)).toHaveText(SOFTWARE);
});

test('Cenário 2: sem fit, o serviço vem vazio e Qualificar espera a escolha', async ({ page }) => {
  const { gravacoes, ficha } = await abrir(page, { comFit: false });

  await ficha.getByRole('button', { name: 'Oportunidade qualificada' }).click();
  const dialogo = qualificar(page);
  const servico = dialogo.getByRole('combobox', { name: 'Serviço' });
  await expect(servico).toHaveText('Escolha');
  await expect(dialogo.getByRole('button', { name: 'Qualificar' })).toBeDisabled();

  await servico.click();
  await page.getByRole('option', { name: LEI_DO_BEM }).click();
  await dialogo.getByRole('button', { name: 'Qualificar' }).click();

  await expect(dialogo).toHaveCount(0);
  expect(updatesDaOportunidade(gravacoes)).toEqual([{ stage: 'qualificado', service_id: 'svc-lei' }]);
});

test('Cenário 1: a recusa do banco (PU001) aparece com a frase dele e nada muda', async ({ page }) => {
  const { conta, ficha } = await abrir(page, { desativados: ['svc-software'] });

  await ficha.getByRole('button', { name: 'Oportunidade qualificada' }).click();
  const dialogo = qualificar(page);
  await dialogo.getByRole('button', { name: 'Qualificar' }).click();

  await expect(page.getByText('Escolha um serviço ativo do catálogo.').first()).toBeVisible();
  await expect(dialogo).toBeVisible();
  expect((conta as unknown as { prospects: Array<{ stage: string }> }).prospects[0].stage).toBe('reuniao_feita');
});

test('Cenário 3: com um orçamento Enviado, o serviço não troca mais', async ({ page }) => {
  const enviado = {
    id: 'orc-1', budget_number: 'ORC-2026-001', prospect_id: OPORTUNIDADE, tenant_id: 'tenant-e2e', status: 'sent', service_id: 'svc-software',
    title: 'Proposta', versao: 1, final_total: 50000, valid_until: '2026-12-25', created_at: '2026-11-25T12:00:00Z', updated_at: '2026-11-25T12:00:00Z',
  };
  const { ficha } = await abrir(page, { oportunidade: { stage: 'qualificado', service_id: 'svc-software' }, orcamentos: [enviado] });
  await expect(servicoNaFicha(page)).toHaveText(SOFTWARE);

  const negocio = ficha.getByRole('region', { name: 'Negócio' });
  await negocio.getByRole('button', { name: 'Editar' }).click();
  await expect(negocio.getByRole('combobox', { name: 'Serviço' })).toBeDisabled();
  await expect(negocio.getByRole('combobox', { name: 'Serviço' })).toHaveText(SOFTWARE);
});
