import { describe, expect, it } from 'vitest';
import {
  entraNoEncerramentoComRenovacao,
  entregaveisQueFaltam,
  erroDaDataDeConclusao,
  exigeResultadoChave,
  faseDoProjeto,
  mostraBlocoDeRenovacao,
  naJanelaDaRenovacao,
  oQueFaltaParaConcluir,
  pendenciasDeEncerramento,
  prazoDosEntregaveis,
} from '@/lib/encerramento';
import {
  DecisaoDeRenovacao,
  FaseDoProjeto,
  TipoDeEntregavel,
  type EncerramentoDoProjeto,
  type EntregavelFeito,
  type LinhaDoProjeto,
  type ProjetoNoEncerramento,
} from '@/types/encerramento';

/** US-0043 — regras do encerramento com renovação (cenários 1 a 14). */

const PROJETOS = 'projetos' as const;
/** Linha Projetos sem regra gravada: 45 dias (US-0098); Governo sem regra: renovação desligada. */
const LINHA_PROJETOS: LinhaDoProjeto = { portfolio: PROJETOS, prazoDaRenovacao: 45 };
const LINHA_GOVERNO: LinhaDoProjeto = { portfolio: 'governo', prazoDaRenovacao: null };

const projeto = (extra: Partial<ProjetoNoEncerramento> = {}): ProjetoNoEncerramento => ({
  portfolio_stage: 'value_delivery',
  start_date: '2026-01-05',
  end_date: '2026-12-31',
  is_continuous: false,
  is_billable: true,
  is_internal_product: false,
  created_at: '2026-01-02T12:00:00Z',
  ...extra,
});

const feito = (tipo: TipoDeEntregavel): EntregavelFeito => ({
  projectId: 'p1',
  tipo,
  feitoEm: '2026-12-20T12:00:00Z',
  feitoPor: 'emp-gp',
  arquivoNome: tipo === TipoDeEntregavel.RESULTADOS ? null : 'arquivo.pdf',
  arquivoOrigem: null,
  arquivoUrl: null,
  projectFileId: null,
});

const SEM_NADA: EncerramentoDoProjeto = { decisao: null, entregaveis: [] };
const TODOS = [TipoDeEntregavel.RESULTADOS, TipoDeEntregavel.VALUE_BOOK, TipoDeEntregavel.CASE].map(feito);

describe('cenário 1: quatro fases no cabeçalho', () => {
  it('Encerramento a 20 dias do fim ou depois dele; antes, Entrega de Valor', () => {
    expect(faseDoProjeto(projeto(), '2026-12-10')).toBe(FaseDoProjeto.ENTREGA_DE_VALOR);
    expect(faseDoProjeto(projeto(), '2026-12-11')).toBe(FaseDoProjeto.ENCERRAMENTO);
    expect(faseDoProjeto(projeto(), '2027-02-01')).toBe(FaseDoProjeto.ENCERRAMENTO);
  });

  it('as fases antigas aparecem como Encerramento, qualquer que seja a data', () => {
    expect(faseDoProjeto(projeto({ portfolio_stage: 'results_presentation' }), '2026-03-01')).toBe(FaseDoProjeto.ENCERRAMENTO);
    expect(faseDoProjeto(projeto({ portfolio_stage: 'learning_case' }), '2026-03-01')).toBe(FaseDoProjeto.ENCERRAMENTO);
  });

  it('planejamento e concluído seguem a fase gravada; contínuo nunca encerra pela data', () => {
    expect(faseDoProjeto(projeto({ portfolio_stage: 'planning' }), '2027-02-01')).toBe(FaseDoProjeto.PLANEJAMENTO);
    expect(faseDoProjeto(projeto({ portfolio_stage: 'completed' }), '2026-03-01')).toBe(FaseDoProjeto.CONCLUIDO);
    expect(faseDoProjeto(projeto({ is_continuous: true, end_date: null }), '2027-02-01')).toBe(FaseDoProjeto.ENTREGA_DE_VALOR);
  });
});

describe('segue a linha Projetos, de cliente, com data de fim', () => {
  it('entra o projeto de cliente da linha Projetos', () => {
    expect(entraNoEncerramentoComRenovacao(projeto(), PROJETOS)).toBe(true);
  });

  it('serviço antigo sem linha e sem serviço seguem a linha Projetos (linha antiga já nasce marcada Projetos)', () => {
    expect(entraNoEncerramentoComRenovacao(projeto(), null)).toBe(true);
    expect(entraNoEncerramentoComRenovacao(projeto(), undefined)).toBe(true);
  });

  it('linhas marcadas Governo e Fomento ficam fora, qualquer que seja o nome', () => {
    expect(entraNoEncerramentoComRenovacao(projeto(), 'governo')).toBe(false);
    expect(entraNoEncerramentoComRenovacao(projeto(), 'fomento')).toBe(false);
  });

  it('contínuo, interno, produto interno e sem data de fim ficam fora', () => {
    expect(entraNoEncerramentoComRenovacao(projeto({ is_continuous: true }), PROJETOS)).toBe(false);
    expect(entraNoEncerramentoComRenovacao(projeto({ is_billable: false }), PROJETOS)).toBe(false);
    expect(entraNoEncerramentoComRenovacao(projeto({ is_internal_product: true }), PROJETOS)).toBe(false);
    expect(entraNoEncerramentoComRenovacao(projeto({ end_date: null }), PROJETOS)).toBe(false);
  });
});

describe('cenários 2 e 3: hora de decidir a renovação', () => {
  it('aparece com 45 dias ou menos até o fim, e não antes', () => {
    expect(naJanelaDaRenovacao(projeto(), '2026-11-15', 45)).toBe(false);
    expect(naJanelaDaRenovacao(projeto(), '2026-11-16', 45)).toBe(true);
    expect(naJanelaDaRenovacao(projeto(), '2027-01-10', 45)).toBe(true);
  });

  it('só em Entrega de Valor ou Encerramento: planejamento e concluído não', () => {
    expect(naJanelaDaRenovacao(projeto({ portfolio_stage: 'planning' }), '2026-12-01', 45)).toBe(false);
    expect(naJanelaDaRenovacao(projeto({ portfolio_stage: 'completed' }), '2026-12-01', 45)).toBe(false);
    expect(naJanelaDaRenovacao(projeto({ portfolio_stage: 'results_presentation' }), '2026-12-01', 45)).toBe(true);
  });

  it('projeto curto (menos de 45 dias) mostra o bloco desde o início', () => {
    const curto = projeto({ start_date: '2026-03-01', end_date: '2026-03-31' });
    expect(mostraBlocoDeRenovacao(curto, 45, '2026-03-01')).toBe(true);
  });

  it('sem prazo (Governo sem regra), contínuo ou interno, o bloco não aparece nem na janela', () => {
    expect(mostraBlocoDeRenovacao(projeto(), null, '2026-12-20')).toBe(false);
    expect(mostraBlocoDeRenovacao(projeto({ is_continuous: true }), 45, '2026-12-20')).toBe(false);
    expect(mostraBlocoDeRenovacao(projeto({ is_billable: false }), 45, '2026-12-20')).toBe(false);
  });
});

describe('pendências no sino do card (cenários 2, 4, 5, 6a e 10)', () => {
  it('na janela e sem decisão: "Decidir a renovação: o projeto termina em dd/mm/aaaa"', () => {
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, SEM_NADA, '2026-11-20')).toEqual([
      { level: 'attention', text: 'Decidir a renovação: o projeto termina em 31/12/2026' },
    ]);
  });

  it('decidida (abrir Oportunidade ou encerra), a pendência sai; desfeita, volta', () => {
    const decidida: EncerramentoDoProjeto = {
      decisao: { projectId: 'p1', decisao: DecisaoDeRenovacao.ENCERRA, prospectId: null, decididaEm: '2026-11-20T12:00:00Z', decididaPor: 'emp-gp' },
      entregaveis: [],
    };
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, decidida, '2026-11-20')).toEqual([]);
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, SEM_NADA, '2026-11-20')).toHaveLength(1);
  });

  it('fora da janela, ou fora da linha Projetos, não há pendência de renovação', () => {
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, SEM_NADA, '2026-10-01')).toEqual([]);
    expect(pendenciasDeEncerramento(projeto(), LINHA_GOVERNO, SEM_NADA, '2026-12-20')).toEqual([]);
    expect(pendenciasDeEncerramento(projeto({ is_continuous: true }), LINHA_PROJETOS, SEM_NADA, '2026-12-20')).toEqual([]);
  });

  it('no Encerramento, com entregável faltando: "Entregáveis de encerramento até" o prazo', () => {
    const decidida: EncerramentoDoProjeto = {
      decisao: { projectId: 'p1', decisao: DecisaoDeRenovacao.RENOVACAO, prospectId: 'pr1', decididaEm: '2026-11-20T12:00:00Z', decididaPor: 'emp-gp' },
      entregaveis: [feito(TipoDeEntregavel.RESULTADOS)],
    };
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, decidida, '2026-12-15')).toEqual([
      { level: 'attention', text: 'Entregáveis de encerramento até 07/01/2027' },
    ]);
  });

  it('depois do prazo, a pendência dos entregáveis aparece como atrasada', () => {
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, SEM_NADA, '2027-01-08')).toContainEqual({
      level: 'late',
      text: 'Entregáveis de encerramento até 07/01/2027',
    });
  });

  it('com os três entregáveis, não há pendência de entregável; concluído não tem pendência', () => {
    expect(pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, { decisao: null, entregaveis: TODOS }, '2026-12-15')).toEqual([
      { level: 'attention', text: 'Decidir a renovação: o projeto termina em 31/12/2026' },
    ]);
    expect(pendenciasDeEncerramento(projeto({ portfolio_stage: 'completed' }), LINHA_PROJETOS, SEM_NADA, '2027-02-01')).toEqual([]);
  });

  it('em Entrega de Valor (a mais de 20 dias do fim), os entregáveis ainda não são pendência', () => {
    const texto = pendenciasDeEncerramento(projeto(), LINHA_PROJETOS, SEM_NADA, '2026-11-20').map((a) => a.text);
    expect(texto.some((t) => t.startsWith('Entregáveis'))).toBe(false);
  });
});

describe('cenários 7 e 12: entregáveis e o que falta para concluir', () => {
  it('prazo uma semana depois da data de fim', () => {
    expect(prazoDosEntregaveis('2026-12-31')).toBe('2027-01-07');
  });

  it('lista o que falta, na ordem da tela', () => {
    expect(entregaveisQueFaltam([feito(TipoDeEntregavel.VALUE_BOOK)])).toEqual([TipoDeEntregavel.RESULTADOS, TipoDeEntregavel.CASE]);
    expect(oQueFaltaParaConcluir(true, [feito(TipoDeEntregavel.RESULTADOS)])).toEqual(['Value book do projeto', 'Case interno do projeto']);
  });

  it('concluir só com os três; fora da linha Projetos não pede entregável', () => {
    expect(oQueFaltaParaConcluir(true, TODOS)).toEqual([]);
    expect(oQueFaltaParaConcluir(false, [])).toEqual([]);
  });
});

describe('cenário 8a: projeto sem resultado-chave', () => {
  it('criado a partir de 24/11/2026 (no fuso da empresa) exige resultado-chave', () => {
    expect(exigeResultadoChave('2026-11-24T03:00:00Z')).toBe(true);
    expect(exigeResultadoChave('2026-12-01T12:00:00Z')).toBe(true);
  });

  it('criado antes confirma sem resultado-chave (23/11 às 23h em Brasília ainda é antes)', () => {
    expect(exigeResultadoChave('2026-11-24T02:00:00Z')).toBe(false);
    expect(exigeResultadoChave('2026-06-01T12:00:00Z')).toBe(false);
  });
});

describe('cenário 11: data de conclusão', () => {
  it('entre o início do projeto e hoje', () => {
    expect(erroDaDataDeConclusao('2026-12-02', '2026-01-05', '2026-12-02')).toBeNull();
    expect(erroDaDataDeConclusao('2026-01-05', '2026-01-05', '2026-12-02')).toBeNull();
  });

  it('não pode ser futura, nem anterior ao início, nem vazia', () => {
    expect(erroDaDataDeConclusao('2026-12-03', '2026-01-05', '2026-12-02')).toBe('A data de conclusão não pode ser futura.');
    expect(erroDaDataDeConclusao('2026-01-04', '2026-01-05', '2026-12-02')).toBe('A data de conclusão não pode ser anterior ao início do projeto.');
    expect(erroDaDataDeConclusao('', '2026-01-05', '2026-12-02')).toBe('Escolha a data de conclusão.');
  });

  it('pode ser diferente da data de fim, antes ou depois dela', () => {
    expect(erroDaDataDeConclusao('2026-11-15', '2026-01-05', '2026-12-02')).toBeNull();
  });
});

describe('cenário 14: reaberto volta ao Encerramento', () => {
  it('a fase gravada na reabertura (results_presentation) é Encerramento mesmo longe da data de fim', () => {
    expect(faseDoProjeto(projeto({ portfolio_stage: 'results_presentation', end_date: '2027-06-30' }), '2026-12-02')).toBe(
      FaseDoProjeto.ENCERRAMENTO,
    );
  });
});
