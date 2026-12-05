import { expect, test, type Page } from '@playwright/test';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';
import type { CenarioDaRenovacao, Gravacao } from './fakes/tipos';

/**
 * US-0098 — o admin configura o prazo da renovação em Configurações › Alertas: por linha de serviço
 * (ligada ou não, com os dias antes do fim) e, dentro dela, cada serviço segue a linha, tem prazo
 * próprio ou fica desligado. O aviso "Renovação do projeto" entra na tabela dos avisos da conta.
 * Desde 05/12/2026 a tela tem três abas: o prazo abre em `?aba=renovacao`.
 */

/** O padrão que o banco devolve para uma conta que nunca mexeu em Alertas, já com o aviso novo. */
const AVISOS_PADRAO = [
  { aviso: 'nf_a_emitir', ligado: true, horario: '05:00:00', responsavel: true, perfis: ['admin'] },
  { aviso: 'pagamento_previsto', ligado: true, horario: '05:00:00', responsavel: true, perfis: [] },
  { aviso: 'renovacao_do_projeto', ligado: true, horario: '08:00:00', responsavel: true, perfis: [] },
  { aviso: 'fechamento_do_ponto', ligado: true, horario: '06:00:00', responsavel: false, perfis: ['admin', 'dp'] },
  { aviso: 'ajuste_de_ponto_parado', ligado: true, horario: '06:00:00', responsavel: false, perfis: ['admin'] },
  { aviso: 'empresa_para_retomar', ligado: true, horario: '08:00:00', responsavel: true, perfis: [] },
  { aviso: 'empresa_acompanhada', ligado: true, horario: null, responsavel: true, perfis: [] },
];

async function abrir(page: Page, renovacao: CenarioDaRenovacao = {}) {
  const falso = await ligarSupabaseFalso(page, { renovacao, rpcs: { alertas_efetivos_da_conta: AVISOS_PADRAO } });
  await page.goto('/configuracoes/alertas?aba=renovacao');
  await expect(page.getByRole('tab', { name: 'Prazo da renovação' })).toHaveAttribute('aria-selected', 'true');
  return falso;
}

const regras = (gravacoes: Gravacao[]) => gravacoes.filter((g) => g.tabela === 'regras_de_renovacao');
const dias = (page: Page, nome: string) => page.getByLabel(`Dias antes do fim: ${nome}`);
const modo = (page: Page, nome: string) => page.getByRole('group', { name: `Renovação: ${nome}` });

test('o padrão é o de hoje; ligar Fomento com 30 dias e dar prazo próprio a um serviço grava só o que mudou', async ({ page }) => {
  const { gravacoes } = await abrir(page);

  // Cenário 1: Projetos ligada com 45 dias, Governo e Fomento desligadas; serviços seguem a linha.
  await expect(page.getByRole('switch', { name: 'Renovação de Projetos ligada' })).toBeChecked();
  await expect(dias(page, 'Projetos')).toHaveValue('45');
  await expect(page.getByRole('switch', { name: 'Renovação de Governo ligada' })).not.toBeChecked();
  await expect(page.getByRole('switch', { name: 'Renovação de Fomento ligada' })).not.toBeChecked();
  await expect(modo(page, 'Sprint 0').getByRole('radio', { name: 'Segue a linha' })).toHaveAttribute('data-state', 'on');
  await expect(page.getByText('Serviços Gerais')).toHaveCount(0);
  await expect(page.getByText('Consultoria antiga')).toHaveCount(0);
  // O aviso fica na aba dos avisos; sem alteração pendente, as abas trocam livremente.
  await page.getByRole('tab', { name: 'Avisos automáticos' }).click();
  await expect(page.getByRole('row', { name: /Renovação do projeto/ })).toContainText('Gestor do projeto');
  await page.getByRole('tab', { name: 'Prazo da renovação' }).click();
  const salvar = page.getByRole('button', { name: 'Salvar' });
  await expect(salvar).toBeDisabled();

  // Cenário 3: Fomento ligada com 30 dias. Cenário 2: Sprint 0 com prazo próprio de 90.
  await page.getByRole('switch', { name: 'Renovação de Fomento ligada' }).click();
  // Com alteração pendente as outras abas travam, até salvar.
  await expect(page.getByRole('tab', { name: 'Avisos automáticos' })).toBeDisabled();
  await dias(page, 'Fomento').fill('30');
  await modo(page, 'Sprint 0').getByRole('radio', { name: 'Próprio' }).click();
  await dias(page, 'Sprint 0').fill('90');
  // Cenário 4: um serviço da linha desligado.
  await modo(page, 'Produto Digital').getByRole('radio', { name: 'Desligado' }).click();
  await salvar.click();
  await expect(page.getByText('Alertas salvos').first()).toBeVisible();

  const [daLinha, dosServicos] = regras(gravacoes);
  expect(daLinha.metodo).toBe('POST');
  expect(daLinha.url).toContain('on_conflict=tenant_id%2Cservice_line_id');
  expect(daLinha.corpo).toEqual([expect.objectContaining({ tenant_id: 'tenant-e2e', service_line_id: 'l-fom', service_id: null, ligada: true, dias: 30 })]);
  expect(dosServicos.url).toContain('on_conflict=tenant_id%2Cservice_id');
  expect(dosServicos.corpo).toEqual([
    expect.objectContaining({ service_line_id: null, service_id: 's-prod', ligada: false, dias: null }),
    expect.objectContaining({ service_line_id: null, service_id: 's-sprint', ligada: true, dias: 90 }),
  ]);
  expect(regras(gravacoes)).toHaveLength(2);
  await expect(salvar).toBeDisabled();
  await expect(page.getByRole('tab', { name: 'Avisos automáticos' })).toBeEnabled();
});

test('a regra gravada aparece; o serviço volta a seguir a linha e a linha Projetos é desligada', async ({ page }) => {
  const { gravacoes } = await abrir(page, {
    regras: [
      { service_line_id: 'l-fom', ligada: true, dias: 30 },
      { service_id: 's-finep', ligada: true, dias: 60 },
    ],
  });
  await expect(page.getByRole('switch', { name: 'Renovação de Fomento ligada' })).toBeChecked();
  await expect(dias(page, 'Fomento')).toHaveValue('30');
  await expect(dias(page, 'FINEP')).toHaveValue('60');

  await modo(page, 'FINEP').getByRole('radio', { name: 'Segue a linha' }).click();
  await page.getByRole('switch', { name: 'Renovação de Projetos ligada' }).click();
  await expect(dias(page, 'Projetos')).toBeDisabled();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Alertas salvos').first()).toBeVisible();

  const [daLinha, volta] = regras(gravacoes);
  expect(daLinha.corpo).toEqual([expect.objectContaining({ service_line_id: 'l-proj', ligada: false, dias: 45 })]);
  expect(volta.metodo).toBe('DELETE');
  expect(volta.url).toContain('service_id=in.%28s-finep%29');
});

test('prazo vazio ou zerado volta a 1 dia ao sair do campo, e acima de 365 fica em 365', async ({ page }) => {
  const { gravacoes } = await abrir(page);
  await dias(page, 'Projetos').fill('0');
  await dias(page, 'Projetos').blur();
  await expect(dias(page, 'Projetos')).toHaveValue('1');
  await dias(page, 'Projetos').fill('900');
  await expect(dias(page, 'Projetos')).toHaveValue('365');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Alertas salvos').first()).toBeVisible();
  expect(regras(gravacoes)[0].corpo).toEqual([expect.objectContaining({ service_line_id: 'l-proj', ligada: true, dias: 365 })]);
});
