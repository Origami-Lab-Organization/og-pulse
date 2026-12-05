import { expect, test } from '@playwright/test';
import { OPORTUNIDADE } from './fakes/prospeccaoFalso';
import { ligarSupabaseFalso } from './fakes/supabaseFalso';

/**
 * US-0100 — o quadro se chama Oportunidades também no endereço. O link antigo
 * (`/comercial/prospeccao?oportunidade=`), guardado em notificação já enviada ou favorito, cai no
 * endereço novo com a ficha aberta; a ficha tem a empresa no título, com o serviço e o nome abaixo.
 */

const COMERCIAL = ['prospeccao:ler', 'prospeccao:editar', 'orcamento:ler'];

test('Cenário 2: o link antigo abre a ficha no endereço novo', async ({ page }) => {
  await ligarSupabaseFalso(page, { capacidades: COMERCIAL, prospeccao: {} });
  await page.goto(`/comercial/prospeccao?oportunidade=${OPORTUNIDADE}`);

  await expect(page).toHaveURL(new RegExp(`/comercial/oportunidades\\?oportunidade=${OPORTUNIDADE}$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Rodosafra' })).toBeVisible();
});

test('Cenários 8 e 11: a ficha tem a empresa no título e, abaixo, o serviço e o nome', async ({ page }) => {
  await ligarSupabaseFalso(page, {
    capacidades: COMERCIAL,
    prospeccao: { oportunidade: { service_id: 'svc-lei', title: 'Fase 2' } },
  });
  await page.goto(`/comercial/oportunidades?oportunidade=${OPORTUNIDADE}`);

  const ficha = page.getByRole('dialog');
  await expect(ficha.getByRole('heading', { name: 'Rodosafra' })).toBeVisible();
  await expect(ficha.getByTitle('Serviço: Fomento › Lei do Bem')).toBeVisible();
  await expect(ficha.getByTitle('Nome: Fase 2')).toBeVisible();
});
