import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EM_ANDAMENTO_NO_OR,
  NOME_DA_FASE_GRAVADA,
  canceladoDesdeNoOr,
  concluidoDesdeNoOr,
  emAndamento,
  estaCancelado,
  situacaoPelaFaseGravada,
  soEmAndamento,
} from '@/lib/projetoEmAndamento';
import { rotuloDaSituacao, situacaoDoProjeto } from '@/lib/situacaoDoProjeto';
import { situacaoDoProjetoDaRelacao } from '@/lib/prospecting/relacao';
import { relacaoDaEmpresa } from '../../supabase/functions/_shared/relacao';
import * as noChat from '../../apps/mcp-drive/src/situacao';
import { PORTFOLIO_STAGE_LABELS } from '@/types/portfolio';
import { FaseDoProjeto } from '@/types/encerramento';

/**
 * US-0095, cenários 1, 2 e 7: a fase é a situação, Cancelado é marca que guarda a fase, e "em
 * andamento" é uma regra só (nem Concluído nem Cancelado) — no app, no chat e na relação da empresa.
 * Hoje é 04/12/2026.
 */
const HOJE = '2026-12-04';
const MARCA = '2026-11-20T12:00:00Z';
const FASES = ['planning', 'value_delivery', 'results_presentation', 'learning_case', 'completed'];

describe('regra única de projeto em andamento (cenário 2)', () => {
  it('Planejamento e Entrega de Valor estão em andamento; Concluído e Cancelado, não', () => {
    expect(emAndamento({ portfolio_stage: 'planning', cancelled_at: null })).toBe(true);
    expect(emAndamento({ portfolio_stage: 'value_delivery', cancelled_at: null })).toBe(true);
    expect(emAndamento({ portfolio_stage: 'completed', cancelled_at: null })).toBe(false);
    expect(emAndamento({ portfolio_stage: 'value_delivery', cancelled_at: MARCA })).toBe(false);
    expect(emAndamento({ portfolio_stage: 'planning', cancelled_at: MARCA })).toBe(false);
  });

  it('a marca é a data do cancelamento', () => {
    expect(estaCancelado({ cancelled_at: MARCA })).toBe(true);
    expect(estaCancelado({ cancelled_at: null })).toBe(false);
    expect(estaCancelado({})).toBe(false);
  });

  it('na consulta: fase diferente de Concluído e sem a marca, no projeto ou no embed', () => {
    const chamadas: unknown[][] = [];
    const consulta = {
      neq: (...a: unknown[]) => (chamadas.push(['neq', ...a]), consulta),
      is: (...a: unknown[]) => (chamadas.push(['is', ...a]), consulta),
    };
    soEmAndamento(consulta);
    soEmAndamento(consulta, 'projects');
    expect(chamadas).toEqual([
      ['neq', 'portfolio_stage', 'completed'],
      ['is', 'cancelled_at', null],
      ['neq', 'projects.portfolio_stage', 'completed'],
      ['is', 'projects.cancelled_at', null],
    ]);
  });

  it('dentro do or: em andamento, concluído sem a marca desde a data, cancelado desde a data', () => {
    expect(EM_ANDAMENTO_NO_OR).toBe('and(portfolio_stage.neq.completed,cancelled_at.is.null)');
    expect(concluidoDesdeNoOr('2025-12-04')).toBe('and(portfolio_stage.eq.completed,cancelled_at.is.null,completed_date.gte.2025-12-04)');
    expect(canceladoDesdeNoOr('2025-12-04')).toBe('cancelled_at.gte.2025-12-04');
  });

  it('o chat usa a mesma regra', () => {
    for (const fase of FASES) {
      for (const marca of [null, MARCA]) {
        const p = { portfolio_stage: fase, cancelled_at: marca };
        expect(noChat.emAndamento(p)).toBe(emAndamento(p));
      }
    }
  });
});

describe('a situação: a fase manda e Cancelado é marca (cenários 1 e 7)', () => {
  it('o cancelado guarda a fase e diz "Cancelado"', () => {
    const p = { portfolio_stage: 'value_delivery', cancelled_at: MARCA, end_date: '2027-06-30', is_continuous: false };
    expect(situacaoDoProjeto(p, HOJE)).toEqual({ fase: FaseDoProjeto.ENTREGA_DE_VALOR, cancelado: true });
    expect(rotuloDaSituacao(p, HOJE)).toBe('Cancelado');
  });

  it('sem a marca, a fase do quadro: Encerramento pela data de fim e pelas duas fases antigas', () => {
    const base = { cancelled_at: null, is_continuous: false };
    expect(rotuloDaSituacao({ ...base, portfolio_stage: 'planning', end_date: null }, HOJE)).toBe('Planejamento');
    expect(rotuloDaSituacao({ ...base, portfolio_stage: 'value_delivery', end_date: '2027-06-30' }, HOJE)).toBe('Entrega de Valor');
    expect(rotuloDaSituacao({ ...base, portfolio_stage: 'value_delivery', end_date: '2026-12-15' }, HOJE)).toBe('Encerramento');
    expect(rotuloDaSituacao({ ...base, portfolio_stage: 'learning_case', end_date: null }, HOJE)).toBe('Encerramento');
    expect(rotuloDaSituacao({ ...base, portfolio_stage: 'completed', end_date: '2026-01-31' }, HOJE)).toBe('Concluído');
  });

  it('nenhuma situação é "Pausado"', () => {
    for (const fase of FASES) {
      for (const marca of [null, MARCA]) {
        expect(rotuloDaSituacao({ portfolio_stage: fase, cancelled_at: marca }, HOJE)).not.toMatch(/paus/i);
      }
    }
  });

  it('o chat diz a mesma situação que a tela, inclusive o Encerramento pela data', () => {
    const fins = [null, '2026-12-10', '2026-12-24', '2026-12-25', '2027-06-30'];
    for (const fase of FASES) {
      for (const marca of [null, MARCA]) {
        for (const fim of fins) {
          for (const continuo of [false, true]) {
            const p = { portfolio_stage: fase, cancelled_at: marca, end_date: fim, is_continuous: continuo };
            expect(noChat.rotuloDaSituacao(p, HOJE)).toBe(rotuloDaSituacao(p, HOJE));
          }
        }
      }
    }
  });

  it('pela fase gravada (relação e MCP de Prospecção): os mesmos nomes do quadro', () => {
    expect(NOME_DA_FASE_GRAVADA).toEqual(PORTFOLIO_STAGE_LABELS);
    expect(situacaoPelaFaseGravada('value_delivery', true)).toBe('Cancelado');
    expect(situacaoPelaFaseGravada('results_presentation', false)).toBe('Encerramento');
    expect(situacaoPelaFaseGravada(null, false)).toBe('Planejamento');
  });
});

describe('a relação da empresa pela regra única', () => {
  const projeto = (fase: string, cancelado: boolean) => ({ id: 'p1', name: 'Portal', fase, cancelado, data: '2026-11-20' });

  it('cliente ativo só com projeto em andamento; o cancelado vira "já foi cliente"', () => {
    const hoje = new Date('2026-12-04T12:00:00Z');
    expect(relacaoDaEmpresa({ projetos: [projeto('value_delivery', false)], oportunidades: [] }, hoje)?.relacao).toBe('cliente_ativo');
    expect(relacaoDaEmpresa({ projetos: [projeto('value_delivery', true)], oportunidades: [] }, hoje)?.relacao).toBe('ja_foi_cliente');
    expect(relacaoDaEmpresa({ projetos: [projeto('completed', false)], oportunidades: [] }, hoje)?.relacao).toBe('ja_foi_cliente');
  });

  it('o texto diz a situação pela fase e pela marca (o status saiu na contração)', () => {
    expect(situacaoDoProjetoDaRelacao(projeto('value_delivery', true))).toBe('Cancelado');
    expect(situacaoDoProjetoDaRelacao(projeto('planning', false))).toBe('Planejamento');
    expect(situacaoDoProjetoDaRelacao(projeto('results_presentation', false))).toBe('Encerramento');
    expect(situacaoDoProjetoDaRelacao(projeto('completed', false))).toBe('Concluído');
  });
});

describe('contração: ninguém lê nem grava o status antigo', () => {
  const fonte = (arquivo: string) => readFileSync(join(process.cwd(), arquivo), 'utf8');

  it('as listas de colunas do projeto não pedem status (o passo 2 apaga a coluna)', async () => {
    const { COLUNAS_DO_PROJETO } = await import('@/services/condicoesComerciaisService');
    expect(COLUNAS_DO_PROJETO.split(',').map((c) => c.trim())).not.toContain('status');
    const membro = fonte('src/services/projectService.ts').match(/COLUNAS_DO_PROJETO_PARA_O_MEMBRO = `([\s\S]*?)`/)?.[1] ?? '';
    expect(membro).toContain('portfolio_stage');
    expect(membro).not.toMatch(/\bstatus\b/);
  });

  it('a Edge Function da relação e o seed do demo não leem nem gravam o status do projeto', () => {
    expect(fonte('supabase/functions/empresas-receita/index.ts')).not.toMatch(/from\("projects"\)\.select\("[^"]*\bstatus\b/);
    const seed = fonte('supabase/functions/seed-demo-tenant/index.ts');
    const projetos = [...seed.matchAll(/from\('projects'\)\.insert\(\{([\s\S]*?)\}\)/g)].map((m) => m[1]);
    expect(projetos).toHaveLength(4);
    projetos.forEach((campos) => {
      expect(campos).not.toMatch(/\bstatus:/);
      expect(campos).toMatch(/portfolio_stage:/);
    });
  });
});

describe('o filtro do chat é a situação (contração)', () => {
  const projeto = (portfolio_stage: string, cancelled_at: string | null = null, end_date: string | null = null) => ({
    portfolio_stage, cancelled_at, end_date, is_continuous: false,
  });

  it('aceita só as cinco situações da tela, não as fases gravadas', () => {
    expect(Object.keys(noChat.SITUACOES_DO_FILTRO)).toEqual(['planejamento', 'entrega_de_valor', 'encerramento', 'concluido', 'cancelado']);
    expect(Object.values(noChat.SITUACOES_DO_FILTRO)).toEqual(['Planejamento', 'Entrega de Valor', 'Encerramento', 'Concluído', 'Cancelado']);
  });

  it('Cancelado é a marca em qualquer fase, e a marca tira o projeto das outras situações', () => {
    const cancelado = projeto('value_delivery', MARCA);
    expect(noChat.naSituacao(cancelado, 'cancelado', HOJE)).toBe(true);
    expect(noChat.naSituacao(cancelado, 'entrega_de_valor', HOJE)).toBe(false);
    expect(noChat.naSituacao(projeto('planning', MARCA), 'planejamento', HOJE)).toBe(false);
    expect(noChat.naSituacao(projeto('completed'), 'concluido', HOJE)).toBe(true);
  });

  it('Encerramento pela data de fim e pelas fases antigas, como no quadro', () => {
    expect(noChat.naSituacao(projeto('value_delivery', null, '2026-12-10'), 'encerramento', HOJE)).toBe(true);
    expect(noChat.naSituacao(projeto('value_delivery', null, '2026-12-10'), 'entrega_de_valor', HOJE)).toBe(false);
    expect(noChat.naSituacao(projeto('value_delivery', null, '2027-06-30'), 'entrega_de_valor', HOJE)).toBe(true);
    expect(noChat.naSituacao(projeto('learning_case'), 'encerramento', HOJE)).toBe(true);
  });

  it('a consulta pré-filtra só por fases que podem dar a situação', () => {
    FASES.forEach((fase) => {
      (['planejamento', 'entrega_de_valor', 'encerramento', 'concluido'] as const).forEach((situacao) => {
        const p = projeto(fase, null, '2026-12-10');
        if (noChat.naSituacao(p, situacao, HOJE)) expect(noChat.FASES_DA_SITUACAO[situacao]).toContain(fase);
      });
    });
  });
});

describe('contração, passo 2: a coluna, o enum, o CHECK e a ponte saem', () => {
  const fonte = (arquivo: string) => readFileSync(join(process.cwd(), arquivo), 'utf8');
  const migration = fonte('supabase/migrations/20261204130000_situacao_unica_apaga_o_status.sql');
  const rollback = fonte('supabase/rollback/20261204130000_situacao_unica_apaga_o_status_rollback.sql');

  it('a trava vem antes de qualquer DROP e para o deploy se alguma função ainda ler o status', () => {
    const trava = migration.indexOf('Ainda leem o status do projeto');
    expect(trava).toBeGreaterThan(0);
    expect(trava).toBeLessThan(migration.search(/^(DROP|ALTER TABLE)\b/m));
  });

  it('apaga a ponte, o CHECK, a coluna e o enum, e a data do cancelamento passa a disparar só pela marca', () => {
    expect(migration).toMatch(/DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public\.projects/);
    expect(migration).toMatch(/DROP FUNCTION IF EXISTS public\.status_segue_a_situacao\(\)/);
    expect(migration).toMatch(/DROP CONSTRAINT IF EXISTS projects_status_segue_a_situacao/);
    expect(migration).toMatch(/DROP COLUMN IF EXISTS status;/);
    expect(migration).toMatch(/DROP TYPE IF EXISTS public\.project_status;/);
    expect(migration).toMatch(/BEFORE INSERT OR UPDATE OF cancelled_at ON public\.projects/);
    // A guarda da marca é do passo 1 e fica.
    expect(migration).not.toMatch(/DROP[^;]*cancelado_guarda_a_marca/);
  });

  it('o rollback não abre transação própria e recria a coluna pela fase e pela marca, com o privilégio de leitura', () => {
    expect(rollback).not.toMatch(/^\s*(BEGIN|COMMIT)\s*;/m);
    expect(rollback).toMatch(/ALTER COLUMN status TYPE public\.project_status USING \(CASE\s+WHEN cancelled_at IS NOT NULL THEN 'cancelled'/);
    expect(rollback).toMatch(/GRANT SELECT \(status\) ON public\.projects TO authenticated/);
    expect(rollback).toMatch(/BEFORE INSERT OR UPDATE OF status, cancelled_at ON public\.projects/);
  });
});
