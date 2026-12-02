import { defineConfig, devices } from '@playwright/test';
import { SUPABASE_FALSO_URL } from './e2e/fakes/supabaseFalso';

/**
 * Ponta a ponta do Pulse (US-0075).
 *
 * Sobe o Vite numa porta própria (8091, nunca a 8080 do dev do dia a dia) apontado para um
 * Supabase que não existe (`*.supabase.test`, domínio reservado que não resolve). Toda chamada ao
 * Supabase é interceptada no navegador por `e2e/fakes/supabaseFalso.ts`: sem login real, sem
 * produção, sem credencial. Qualquer outra requisição para fora do Vite é abortada.
 *
 * Rodar: `npm run test:e2e` (headless, chromium).
 */
const PORTA = 8091;
const BASE = `http://127.0.0.1:${PORTA}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    command: `npx vite --port ${PORTA} --strictPort --host 127.0.0.1`,
    url: BASE,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: SUPABASE_FALSO_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'chave-falsa-do-e2e',
      VITE_SUPABASE_PROJECT_ID: 'pulse-e2e',
    },
  },
});
