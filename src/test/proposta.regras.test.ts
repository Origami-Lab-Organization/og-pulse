import { describe, expect, it } from 'vitest';
import { qualificarDispensaBant } from '@/lib/prospecting/bant';
import { calculateProspectingFunnel } from '@/lib/prospecting/metrics';
import {
  AVISO_DA_PROPOSTA,
  ENTRADA_EM_PROPOSTA,
  FRASE_ACEITO_PEDE_PROPOSTA,
  FRASE_GANHO_SO_SAI_POR_DESFAZER,
  FRASE_PROPOSTA_SO_SAI_PARA_DESFECHO,
  MOTIVO_OUTRA_VERSAO_ACEITA,
  ROTULO_DO_AVISO,
  aceitoAbreOGanho,
  avisoDaProposta,
  entradaEmProposta,
  ganhoPedeEscolha,
  opcoesDoGanho,
  orcamentoDoAviso,
  orcamentoDoGanho,
  rotuloDoMotivoDaRecusa,
  travaDaProposta,
  travaDoAceito,
  travaDoGanho,
} from '@/lib/prospecting/proposta';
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

const orc = (id: string, status: string, enviado_em: string | null = null, estado_da_versao_anterior: string | null = null) => ({
  id,
  title: `Orçamento ${id}`,
  status,
  enviado_em,
  estado_da_versao_anterior,
});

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

  it('de Proposta e de Ganho não há "Voltar para…" (decisões de 03/12): o Ganho só sai por Desfazer ou Perda', () => {
    expect(previousStagesOf('proposta')).toEqual([]);
    expect(previousStagesOf('ganho')).toEqual([]);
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

  it('com um Enviado só, é ele', () => {
    expect(orcamentoDoGanho([orc('e', 'sent'), orc('r', 'draft')])?.id).toBe('e');
    expect(ganhoPedeEscolha([orc('e', 'sent'), orc('r', 'draft')])).toBe(false);
  });

  it('com mais de um Enviado, a pessoa escolhe; sem escolha, nenhum (decisão 4)', () => {
    const lista = [orc('a', 'sent', '2026-12-01T10:00:00Z'), orc('b', 'sent', '2026-12-02T10:00:00Z'), orc('c', 'draft')];
    expect(opcoesDoGanho(lista).map((o) => o.id)).toEqual(['a', 'b']);
    expect(ganhoPedeEscolha(lista)).toBe(true);
    expect(orcamentoDoGanho(lista)).toBeNull();
    expect(orcamentoDoGanho(lista, 'a')?.id).toBe('a');
  });

  it('a escolha só vale entre as opções: Rascunho ou de outra Oportunidade, nenhum', () => {
    const lista = [orc('a', 'sent'), orc('b', 'sent'), orc('c', 'draft')];
    expect(orcamentoDoGanho(lista, 'c')).toBeNull();
    expect(orcamentoDoGanho(lista, 'outro')).toBeNull();
  });

  it('o já Aceito vale antes do Enviado, e é a única opção', () => {
    const lista = [orc('e', 'sent', '2026-12-02T10:00:00Z'), orc('a', 'approved')];
    expect(orcamentoDoGanho(lista)?.id).toBe('a');
    expect(opcoesDoGanho(lista).map((o) => o.id)).toEqual(['a']);
  });

  it('sem orçamento, ou só com Rascunho, não há Ganho', () => {
    expect(orcamentoDoGanho([])).toBeNull();
    expect(orcamentoDoGanho([orc('r', 'draft'), orc('x', 'rejected'), orc('v', 'expired')])).toBeNull();
  });
});

describe('Decisão 1: Proposta sem volta', () => {
  it('de Proposta só para Ganho ou Perda; para trás, a frase do banco', () => {
    expect(travaDaProposta('proposta', 'ganho')).toBeNull();
    expect(travaDaProposta('proposta', 'descartado')).toBeNull();
    expect(travaDaProposta('proposta', 'qualificado')).toBe(FRASE_PROPOSTA_SO_SAI_PARA_DESFECHO);
    expect(travaDaProposta('proposta', 'a_abordar')).toBe(FRASE_PROPOSTA_SO_SAI_PARA_DESFECHO);
  });

  it('fora de Proposta a trava não vale', () => {
    expect(travaDaProposta('qualificado', 'a_abordar')).toBeNull();
    expect(travaDaProposta('ganho', 'proposta')).toBeNull();
  });
});

describe('BANT na volta para Oportunidade qualificada', () => {
  it('voltar de um desfecho é correção e não passa pelo BANT; avançar passa; de Proposta não se volta', () => {
    expect(qualificarDispensaBant('proposta')).toBe(false);
    expect(qualificarDispensaBant('ganho')).toBe(true);
    expect(qualificarDispensaBant('descartado')).toBe(true);
    expect(qualificarDispensaBant('reuniao_feita')).toBe(false);
  });
});

describe('Decisão 2: aviso do orçamento vencido ou recusado', () => {
  it('em Proposta, sem Enviado nem Aceito, o último Vencido ou Recusado dá o aviso', () => {
    expect(avisoDaProposta('proposta', [orc('v', 'expired'), orc('r', 'rejected')])).toBe(AVISO_DA_PROPOSTA.VENCIDO);
    expect(avisoDaProposta('proposta', [orc('r', 'rejected'), orc('v', 'expired')])).toBe(AVISO_DA_PROPOSTA.RECUSADO);
    expect(ROTULO_DO_AVISO[AVISO_DA_PROPOSTA.VENCIDO]).toBe('Orçamento vencido');
    expect(ROTULO_DO_AVISO[AVISO_DA_PROPOSTA.RECUSADO]).toBe('Orçamento recusado');
  });

  it('com um Enviado (ou Aceito), sem aviso', () => {
    expect(avisoDaProposta('proposta', [orc('r', 'rejected'), orc('e', 'sent')])).toBeNull();
    expect(avisoDaProposta('proposta', [orc('r', 'rejected'), orc('a', 'approved')])).toBeNull();
  });

  it('fora de Proposta, sem aviso', () => {
    expect(avisoDaProposta('qualificado', [orc('r', 'rejected')])).toBeNull();
    expect(avisoDaProposta('ganho', [orc('v', 'expired')])).toBeNull();
  });

  it('a nova versão em Rascunho mantém o aviso da anterior; enviada, ele sai', () => {
    const rascunho = [orc('r', 'draft', null, 'rejected')];
    expect(avisoDaProposta('proposta', rascunho)).toBe(AVISO_DA_PROPOSTA.RECUSADO);
    expect(orcamentoDoAviso('proposta', rascunho)?.id).toBe('r');
    expect(avisoDaProposta('proposta', [orc('r', 'draft', null, 'expired')])).toBe(AVISO_DA_PROPOSTA.VENCIDO);
    expect(avisoDaProposta('proposta', [orc('r', 'sent', '2026-12-03T10:00:00Z', 'rejected')])).toBeNull();
  });

  it('a nova versão de um Enviado, em Rascunho, avisa que o orçamento está em rascunho', () => {
    expect(avisoDaProposta('proposta', [orc('r', 'draft', null, 'sent')])).toBe(AVISO_DA_PROPOSTA.EM_RASCUNHO);
  });

  it('o Rascunho que nunca foi enviado não dá aviso, e o orçamento do aviso é o que terminou', () => {
    const lista = [orc('novo', 'draft'), orc('velho', 'expired')];
    expect(avisoDaProposta('proposta', [orc('novo', 'draft')])).toBeNull();
    expect(orcamentoDoAviso('proposta', lista)?.id).toBe('velho');
    expect(orcamentoDoAviso('qualificado', lista)).toBeNull();
  });
});

describe('Decisão 4: Aceito abre o Ganho', () => {
  it('abre só para a Oportunidade em Proposta; sem Oportunidade ou já em Ganho, só registra a resposta', () => {
    expect(aceitoAbreOGanho('proposta')).toBe(true);
    expect(aceitoAbreOGanho('ganho')).toBe(false);
    expect(aceitoAbreOGanho('qualificado')).toBe(false);
    expect(aceitoAbreOGanho(null)).toBe(false);
    expect(aceitoAbreOGanho(undefined)).toBe(false);
  });
});

describe('Decisão de 03/12: Aceito pede a qualificação antes', () => {
  it.each(['respondeu', 'reuniao_feita', 'qualificado'])('em "%s", o Aceito fica travado com o motivo', (etapa) => {
    expect(travaDoAceito(etapa)).toBe(FRASE_ACEITO_PEDE_PROPOSTA);
  });

  it('em Proposta, em Ganho ou sem Oportunidade, o Aceito fica livre', () => {
    expect(travaDoAceito('proposta')).toBeNull();
    expect(travaDoAceito('ganho')).toBeNull();
    expect(travaDoAceito(null)).toBeNull();
    expect(travaDoAceito(undefined)).toBeNull();
  });
});

describe('Decisão de 03/12: o Ganho só sai por Desfazer ou Perda', () => {
  it('do Ganho, o arrasto para qualquer etapa aberta é recusado com a frase', () => {
    expect(travaDoGanho('ganho', 'qualificado')).toBe(FRASE_GANHO_SO_SAI_POR_DESFAZER);
    expect(travaDoGanho('ganho', 'proposta')).toBe(FRASE_GANHO_SO_SAI_POR_DESFAZER);
    expect(travaDoGanho('ganho', 'reuniao_feita')).toBe(FRASE_GANHO_SO_SAI_POR_DESFAZER);
  });

  it('a Perda sai do Ganho; fora do Ganho, a trava não se aplica', () => {
    expect(travaDoGanho('ganho', 'descartado')).toBeNull();
    expect(travaDoGanho('ganho', 'ganho')).toBeNull();
    expect(travaDoGanho('qualificado', 'reuniao_feita')).toBeNull();
  });
});

describe('Decisão de 03/12: os outros Enviados recusados como "outra versão aceita"', () => {
  const rotuloDaPerda = (m: string) => `Perda: ${m}`;

  it('o motivo próprio tem rótulo próprio, fora da lista de Perda', () => {
    expect(rotuloDoMotivoDaRecusa(MOTIVO_OUTRA_VERSAO_ACEITA, rotuloDaPerda)).toBe('Outra versão aceita');
  });

  it('os demais motivos usam o rótulo da Perda', () => {
    expect(rotuloDoMotivoDaRecusa('preco', rotuloDaPerda)).toBe('Perda: preco');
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
