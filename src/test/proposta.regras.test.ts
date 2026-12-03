import { describe, expect, it } from 'vitest';
import { qualificarDispensaBant } from '@/lib/prospecting/bant';
import { calculateProspectingFunnel } from '@/lib/prospecting/metrics';
import { ENTRADA_EM_PROPOSTA, entradaEmProposta, orcamentoDoGanho } from '@/lib/prospecting/proposta';
import { podeTerOrcamento } from '@/lib/budget/estadoDoOrcamento';
import {
  PROSPECT_BOARD_STAGES,
  PROSPECT_NEXT_STAGE,
  advanceModeFor,
  canWin,
  getProspectStageLabel,
  previousStagesOf,
  type ProspectStage,
  type ProspectWithCompany,
} from '@/types/prospect';
import type { ProspectActivityWithOwner } from '@/types/prospect';

/** US-0092 (03/12/2026): a etapa Proposta e o Ganho pelo orçamento — as regras puras da tela e do MCP. */

const orc = (id: string, status: string, enviado_em: string | null = null) => ({ id, title: `Orçamento ${id}`, status, enviado_em });

describe('etapa Proposta', () => {
  it('fica entre Oportunidade qualificada e Ganho, com o rótulo "Proposta", no quadro', () => {
    expect(getProspectStageLabel('proposta')).toBe('Proposta');
    const i = PROSPECT_BOARD_STAGES.indexOf('proposta');
    expect(PROSPECT_BOARD_STAGES[i - 1]).toBe('qualificado');
    expect(PROSPECT_BOARD_STAGES[i + 1]).toBe('ganho');
  });

  it('o próximo passo da qualificada é Proposta, e o de Proposta é Ganho', () => {
    expect(PROSPECT_NEXT_STAGE.qualificado).toBe('proposta');
    expect(PROSPECT_NEXT_STAGE.proposta).toBe('ganho');
    expect(advanceModeFor('proposta')).toBe('proposal');
  });

  it('de Proposta dá para voltar à qualificada; de Ganho, também para Proposta', () => {
    expect(previousStagesOf('proposta')).toContain('qualificado');
    expect(previousStagesOf('ganho')).toContain('proposta');
  });

  it('o orçamento nasce também em Proposta', () => {
    expect(podeTerOrcamento('proposta')).toBe(true);
  });
});

describe('Cenário 2: como a Oportunidade entra em Proposta', () => {
  it('com orçamento Enviado, move', () => {
    expect(entradaEmProposta([orc('r', 'draft'), orc('e', 'sent')])).toEqual({ tipo: ENTRADA_EM_PROPOSTA.MOVER });
  });

  it('com só o Rascunho, pede a confirmação do envio do mais recente', () => {
    const lista = [orc('novo', 'draft'), orc('velho', 'draft'), orc('x', 'rejected')];
    expect(entradaEmProposta(lista)).toEqual({ tipo: ENTRADA_EM_PROPOSTA.CONFIRMAR_ENVIO, rascunho: lista[0] });
  });

  it('sem orçamento (ou só Recusado, Vencido ou Aceito), não há o que enviar', () => {
    expect(entradaEmProposta([])).toEqual({ tipo: ENTRADA_EM_PROPOSTA.SEM_ORCAMENTO });
    expect(entradaEmProposta([orc('x', 'rejected'), orc('y', 'expired')])).toEqual({ tipo: ENTRADA_EM_PROPOSTA.SEM_ORCAMENTO });
  });

  it('o "proposal" de antes do de-para conta como Enviado', () => {
    expect(entradaEmProposta([orc('p', 'proposal')]).tipo).toBe(ENTRADA_EM_PROPOSTA.MOVER);
  });
});

describe('Cenário 4: Ganho é o aceite do orçamento enviado', () => {
  it('só de Proposta', () => {
    const etapas: ProspectStage[] = ['reuniao_feita', 'qualificado', 'proposta'];
    expect(etapas.filter((stage) => canWin({ stage }))).toEqual(['proposta']);
  });

  it('aceita o Enviado mais recente', () => {
    const lista = [orc('a', 'sent', '2026-12-01T10:00:00Z'), orc('b', 'sent', '2026-12-02T10:00:00Z'), orc('c', 'draft')];
    expect(orcamentoDoGanho(lista)?.id).toBe('b');
  });

  it('o já Aceito vale antes do Enviado', () => {
    expect(orcamentoDoGanho([orc('e', 'sent', '2026-12-02T10:00:00Z'), orc('a', 'approved')])?.id).toBe('a');
  });

  it('sem orçamento, ou só com Rascunho, não há Ganho', () => {
    expect(orcamentoDoGanho([])).toBeNull();
    expect(orcamentoDoGanho([orc('r', 'draft'), orc('x', 'rejected'), orc('v', 'expired')])).toBeNull();
  });
});

describe('BANT na volta para Oportunidade qualificada', () => {
  it('voltar de Proposta (ou de um desfecho) é correção e não passa pelo BANT; avançar passa', () => {
    expect(qualificarDispensaBant('proposta')).toBe(true);
    expect(qualificarDispensaBant('ganho')).toBe(true);
    expect(qualificarDispensaBant('descartado')).toBe(true);
    expect(qualificarDispensaBant('reuniao_feita')).toBe(false);
  });
});

describe('métricas comerciais', () => {
  it('quem está em Proposta conta como reunião feita e qualificada no funil', () => {
    const p = { id: 'p1', stage: 'proposta', company_id: 'c1' } as unknown as ProspectWithCompany;
    const atividade = { prospect_id: 'p1', got_response: true } as unknown as ProspectActivityWithOwner;
    const funil = calculateProspectingFunnel([p], [atividade]);
    const passo = (chave: string) => funil.steps.find((s) => s.key === chave)?.value;
    expect(passo('feitas')).toBe(1);
    expect(passo('qualificadas')).toBe(1);
  });
});
