import { describe, expect, it } from 'vitest';
import {
  ABA_DO_PLANEJAMENTO,
  TEXTO_DA_PENDENCIA,
  alertaDaLinhaDeBase,
  compararComAReferencia,
  desviosDaLinhaDeBase,
  destinoDoCard,
  linhaDeBasePendente,
  pendenciaDaLinhaDeBase,
  rotuloDaReferencia,
  semOrcamento,
} from '@/lib/linhaDeBase';
import type { LinhaDeBase, ProjetoDaLinhaDeBase } from '@/types/linhaDeBase';

/**
 * US-0094 — a regra única da linha de base: quem é "sem orçamento" (o espelho de
 * `projeto_sem_orcamento` no banco), a pendência que leva ao planejamento e o planejado contra a
 * linha de base. O banco está provado no ensaio `supabase/tests/us-0094-ativos-e-linha-de-base.sql`.
 */

const projeto = (extra: Partial<ProjetoDaLinhaDeBase> = {}): ProjetoDaLinhaDeBase => ({
  id: 'p1',
  budget_id: null,
  is_billable: true,
  is_internal_product: false,
  portfolio_stage: 'value_delivery',
  cancelled_at: null,
  ...extra,
});

const linhaDeBase: LinhaDeBase = {
  project_id: 'p1',
  receita_prevista: 30000,
  custo_da_equipe: 10000,
  custos: 1000,
  horas: 60,
  custos_por_categoria: { supplier: 1000 },
  origem: 'concluir_planejamento',
  fixada_em: '2026-12-03T12:00:00Z',
  fixada_por_nome: 'GP',
};

describe('US-0094 cenário 2 e 6 — quem é "sem orçamento"', () => {
  it('projeto de cliente da linha Projetos sem orçamento', () => {
    expect(semOrcamento(projeto(), 'projetos')).toBe(true);
  });
  it('projeto sem linha no catálogo segue a linha Projetos', () => {
    expect(semOrcamento(projeto(), null)).toBe(true);
  });
  it('com orçamento não leva a marca nem a linha de base', () => {
    expect(semOrcamento(projeto({ budget_id: 'orc' }), 'projetos')).toBe(false);
  });
  it('Fomento e Governo ficam de fora (épico próprio)', () => {
    expect(semOrcamento(projeto(), 'fomento')).toBe(false);
    expect(semOrcamento(projeto(), 'governo')).toBe(false);
  });
  it('produto interno e projeto não faturável ficam de fora', () => {
    expect(semOrcamento(projeto({ is_internal_product: true }), 'projetos')).toBe(false);
    expect(semOrcamento(projeto({ is_billable: false }), 'projetos')).toBe(false);
  });
});

describe('US-0094 cenário 5 — a pendência de quem não tem linha de base', () => {
  it('em andamento sem linha de base: pendente', () => {
    expect(linhaDeBasePendente(projeto(), 'projetos', false)).toBe(true);
    expect(linhaDeBasePendente(projeto({ portfolio_stage: 'learning_case' }), 'projetos', false)).toBe(true);
  });
  it('com linha de base, em Planejamento, concluído ou cancelado: sem pendência', () => {
    expect(linhaDeBasePendente(projeto(), 'projetos', true)).toBe(false);
    expect(linhaDeBasePendente(projeto({ portfolio_stage: 'planning' }), 'projetos', false)).toBe(false);
    expect(linhaDeBasePendente(projeto({ portfolio_stage: 'completed' }), 'projetos', false)).toBe(false);
    expect(linhaDeBasePendente(projeto({ cancelled_at: '2026-12-01T00:00:00Z' }), 'projetos', false)).toBe(false);
  });
  it('com orçamento: sem pendência', () => {
    expect(linhaDeBasePendente(projeto({ budget_id: 'orc' }), 'projetos', false)).toBe(false);
  });
  it('a pendência do sino leva ao planejamento do projeto', () => {
    expect(pendenciaDaLinhaDeBase(projeto(), 'projetos', false)).toEqual([
      { level: 'attention', text: TEXTO_DA_PENDENCIA, href: `/projects/p1?tab=${ABA_DO_PLANEJAMENTO}` },
    ]);
    expect(pendenciaDaLinhaDeBase(projeto(), 'projetos', true)).toEqual([]);
    expect(alertaDaLinhaDeBase('p1', false)).toEqual([]);
  });
  it('o card leva à pendência com link; sem ela, ao projeto', () => {
    expect(destinoDoCard('p1', [{ level: 'late', text: 'Parcela vencida' }])).toBe('/projects/p1');
    expect(destinoDoCard('p1', pendenciaDaLinhaDeBase(projeto(), 'projetos', false))).toBe(`/projects/p1?tab=${ABA_DO_PLANEJAMENTO}`);
  });
});

describe('US-0094 cenário 2 — onde o orçado compara, o sem orçamento compara com a linha de base', () => {
  const planejado = { contract: 30000, commission: 0, labor: 12000, costs: 1000 };

  it('sem orçamento e com linha de base: compara com ela, sem pedir aprovação', () => {
    const comparacao = compararComAReferencia(planejado, null, linhaDeBase);
    expect(comparacao.referencia).toBe('linha_de_base');
    expect(comparacao.budgeted?.labor).toBe(10000);
    expect(comparacao.budgeted?.result).toBe(19000);
    expect(comparacao.planned.result).toBe(17000);
    expect(comparacao.shortfall).toBe(0);
    expect(rotuloDaReferencia(comparacao)).toBe('Linha de base');
  });
  it('com orçamento: compara com o orçado, como antes (cenário 6)', () => {
    const orcado = { contract: 30000, commission: 0, labor: 10000, costs: 1000 };
    const comparacao = compararComAReferencia(planejado, orcado, linhaDeBase);
    expect(comparacao.referencia).toBe('orcado');
    expect(comparacao.shortfall).toBe(2000);
    expect(rotuloDaReferencia(comparacao)).toBe('Orçado');
  });
  it('sem orçamento e sem linha de base: não compara', () => {
    expect(compararComAReferencia(planejado, null, null).budgeted).toBeNull();
  });
});

describe('US-0094 cenário 7 — a linha de base não muda; a mudança aparece como desvio', () => {
  it('desvio = planejado de hoje − linha de base; custo a mais e resultado a menos pioram', () => {
    const linhas = desviosDaLinhaDeBase(linhaDeBase, { receita: 30000, equipe: 12000, custos: 1500 });
    expect(linhas.map((l) => [l.rotulo, l.linhaDeBase, l.planejado, l.desvio, l.piora])).toEqual([
      ['Receita', 30000, 30000, 0, false],
      ['Equipe', 10000, 12000, 2000, true],
      ['Custos', 1000, 1500, 500, true],
      ['Resultado', 19000, 16500, -2500, true],
    ]);
  });
  it('sem mudança, nenhum desvio', () => {
    const linhas = desviosDaLinhaDeBase(linhaDeBase, { receita: 30000, equipe: 10000, custos: 1000 });
    expect(linhas.every((l) => l.desvio === 0 && !l.piora)).toBe(true);
  });
});
