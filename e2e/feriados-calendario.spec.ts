import { expect, test, type Page } from '@playwright/test';
import { ANO_DOS_FERIADOS, ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * US-0078 — Feriados e folgas no calendário do ano (Victor, 02/12/2026). A tela abre no calendário
 * com os 12 meses; clicar num dia abre as ações dele; o teclado anda pelos dias com as setas, Enter
 * abre as ações e Esc fecha. O ano é o de hoje, como a tela abre.
 */

const ANO = ANO_DOS_FERIADOS;
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Um dia útil de julho que não é hoje (julho não tem feriado na conta fictícia). */
function diaUtilDeJulho(): Date {
  const hoje = iso(new Date());
  for (let d = 6; d <= 31; d++) {
    const data = new Date(ANO, 6, d);
    if (data.getDay() % 6 !== 0 && iso(data) !== hoje) return data;
  }
  throw new Error('julho sem dia útil');
}

const porExtenso = (data: Date) => `${SEMANA[data.getDay()]}, ${data.getDate()} de julho de ${ANO}`;

async function abrirFeriados(page: Page) {
  const banco = await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/feriados');
  await expect(page.getByRole('grid', { name: `Janeiro de ${ANO}` })).toBeVisible();
  return banco;
}

const tiradentes = (page: Page) => page.getByRole('button', { name: new RegExp(`21 de abril de ${ANO}, Tiradentes, feriado nacional`) });

test('abre no calendário do ano: 12 meses, 4 por linha no desktop e o total na barra', async ({ page }) => {
  await abrirFeriados(page);
  await expect(page.getByRole('grid')).toHaveCount(12);
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText(/^3 feriados · 1 folga · \d+ dias úteis$/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Legenda' }).getByRole('listitem')).toHaveText([
    'Feriado nacional',
    'Feriado com o dia trocado',
    'Folga ou feriado da cidade',
    'Desligado',
  ]);

  const topo = async (mes: string) => (await page.getByRole('grid', { name: `${mes} de ${ANO}` }).boundingBox())!.y;
  const [jan, fev, mar, abr, mai] = await Promise.all(['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio'].map(topo));
  expect([fev, mar, abr]).toEqual([jan, jan, jan]);
  expect(mai).toBeGreaterThan(jan);
});

test('só o calendário: sem o "Calendário | Lista", e o endereço antigo com ?visao=lista abre o calendário', async ({ page }) => {
  await ligarSupabaseFalso(page);
  await page.goto('/configuracoes/feriados?visao=lista');
  await expect(page.getByRole('grid', { name: `Janeiro de ${ANO}` })).toBeVisible();
  await expect(page.getByRole('grid')).toHaveCount(12);
  await expect(page.getByRole('radio', { name: 'Calendário' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Lista' })).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('clique no Tiradentes → Trocar o dia, dentro do ano, grava só a data', async ({ page }) => {
  const { gravacoes } = await abrirFeriados(page);
  await tiradentes(page).click();
  const acoes = page.getByRole('dialog', { name: 'Tiradentes' });
  await expect(acoes.getByRole('button')).toHaveText(['Trocar o dia', 'Desligar']);

  await acoes.getByRole('button', { name: 'Trocar o dia' }).click();
  const campo = page.getByLabel(`Data em ${ANO}`);
  await expect(campo).toHaveValue(`${ANO}-04-21`);
  await expect(campo).toHaveAttribute('min', `${ANO}-01-01`);
  await expect(campo).toHaveAttribute('max', `${ANO}-12-31`);
  await campo.fill(`${ANO}-04-20`);
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect.poll(() => gravacoes.filter((g) => g.tabela === 'company_holidays' && g.metodo === 'PATCH').length).toBe(1);
  const patch = gravacoes.find((g) => g.metodo === 'PATCH')!;
  expect(patch.corpo).toEqual({ specific_date: `${ANO}-04-20` });
  expect(patch.url).toContain('id=eq.fer-tiradentes');
});

test('clique num dia útil → Criar folga abre o formulário com a data e grava a folga', async ({ page }) => {
  const { gravacoes } = await abrirFeriados(page);
  const dia = diaUtilDeJulho();
  await page.getByRole('button', { name: new RegExp(`^${porExtenso(dia)}, dia útil`) }).click();

  const acoes = page.getByRole('dialog', { name: `${SEMANA[dia.getDay()]}, ${String(dia.getDate()).padStart(2, '0')}/07/${ANO}` });
  await expect(acoes.getByRole('button')).toHaveText(['Criar folga', 'Criar feriado da cidade']);
  await acoes.getByRole('button', { name: 'Criar folga' }).click();

  const formulario = page.getByRole('dialog', { name: 'Nova folga' });
  await expect(formulario.getByLabel('Data *')).toHaveValue(iso(dia));
  await expect(formulario.getByRole('radio', { name: /Pontual/ })).toBeChecked();
  await formulario.getByLabel('Nome do Feriado *').fill('Emenda');
  await formulario.getByRole('button', { name: 'Salvar' }).click();

  await expect.poll(() => gravacoes.filter((g) => g.tabela === 'company_holidays' && g.metodo === 'POST').length).toBe(1);
  expect(gravacoes.find((g) => g.metodo === 'POST')!.corpo).toMatchObject({ name: 'Emenda', holiday_type: 'one_time', specific_date: iso(dia) });
});

test('teclado: tooltip no foco, setas entre os dias, Enter abre as ações e Esc fecha', async ({ page }) => {
  await abrirFeriados(page);

  await tiradentes(page).focus();
  await expect(page.getByRole('tooltip')).toHaveText('Tiradentes');

  // Do Tiradentes, → vai ao dia seguinte e ↓ à semana seguinte, como numa folha de calendário.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(':focus')).toHaveAccessibleName(new RegExp(`^[^,]+, 22 de abril de ${ANO}`));
  await page.keyboard.press('ArrowDown');
  const dia = page.locator(':focus');
  await expect(dia).toHaveAccessibleName(new RegExp(`^[^,]+, 29 de abril de ${ANO}`));
  await expect(dia).toHaveAttribute('tabindex', '0');
  await expect(tiradentes(page)).toHaveAttribute('tabindex', '-1');

  await page.keyboard.press('Enter');
  const acoes = page.getByRole('dialog');
  await expect(acoes).toBeVisible();
  await expect(acoes.getByRole('button').first()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(acoes).toBeHidden();
  await expect(page.getByRole('button', { name: new RegExp(`^[^,]+, 29 de abril de ${ANO}`) })).toBeFocused();
});

test('seletor de ano (US-0081): só a lista, sem setas, do primeiro ano com feriado ao atual + 3; escolher refaz o calendário', async ({ page }) => {
  await abrirFeriados(page);
  const ano = page.getByRole('combobox', { name: 'Ano' });
  await expect(ano).toHaveText(String(ANO));
  await expect(page.getByRole('button', { name: 'Ano anterior' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Próximo ano' })).toHaveCount(0);

  await ano.click();
  const lista = page.getByRole('listbox');
  await expect(lista.getByRole('option')).toHaveText([ANO + 3, ANO + 2, ANO + 1, ANO].map(String));
  await expect(lista.getByRole('option', { name: 'Ano atual' })).toHaveCount(0);

  // Teclado: a lista abre no ano mostrado; ↑ sobe para o seguinte, Enter escolhe.
  await expect(lista.getByRole('option', { name: String(ANO) })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(lista.getByRole('option', { name: String(ANO + 1) })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(lista).toBeHidden();
  await expect(ano).toHaveText(String(ANO + 1));
  await expect(page.getByRole('grid', { name: `Janeiro de ${ANO + 1}` })).toBeVisible();
  await expect(tiradentes(page)).toHaveCount(0);

  await ano.click();
  await page.getByRole('option', { name: String(ANO + 3) }).click();
  await expect(page.getByRole('grid', { name: `Janeiro de ${ANO + 3}` })).toBeVisible();
});
