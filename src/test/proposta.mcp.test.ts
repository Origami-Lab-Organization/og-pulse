import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0092 no MCP da Prospecção (TD-0022: a mesma regra da tela). `move_contact_stage` para Proposta
 * só envia o Rascunho com a confirmação da pessoa e não tira ninguém de Proposta para trás;
 * `mark_contact_won` recusa sem orçamento enviado e, com mais de um, exige `orcamento_id`;
 * `get_contact` traz o aviso do orçamento vencido ou recusado.
 * As ferramentas chamam `apps/mcp-prospeccao/src/proposta.ts`; o banco é o `data.ts`, falso aqui.
 */

const { db } = vi.hoisted(() => {
  class ProspeccaoError extends Error {}
  return {
    db: {
      ProspeccaoError,
      orcamentosDoContato: vi.fn(),
      enviarOrcamento: vi.fn(async () => undefined),
      moverEtapa: vi.fn(async () => undefined),
      definirServico: vi.fn(async () => undefined),
    },
  };
});

vi.mock('../../apps/mcp-prospeccao/src/data', () => db);

import {
  exigirSaidaDaProposta,
  exigirSaidaDoGanho,
  ganhoPeloOrcamento,
  levarParaProposta,
  orcamentoParaOGanho,
} from '../../apps/mcp-prospeccao/src/proposta';
import { negocio } from '../../apps/mcp-prospeccao/src/format';
import type { ProspectWithCompany } from '@/types/prospect';
import type { ContactDeal } from '../../apps/mcp-prospeccao/src/types';

const orc = (id: string, status: string, final_total = 1000) => ({ id, title: `Orçamento ${id}`, status, final_total, enviado_em: null });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('move_contact_stage para Proposta', () => {
  it('com só o Rascunho e sem a confirmação da pessoa, pergunta e não muda nada', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('r1', 'draft')]);

    const frase = await levarParaProposta('p1', false);

    expect(frase).toMatch(/Pergunte à pessoa se ele já foi enviado/);
    expect(db.enviarOrcamento).not.toHaveBeenCalled();
    expect(db.moverEtapa).not.toHaveBeenCalled();
  });

  it('com a confirmação, o Rascunho vira Enviado (o banco leva a Oportunidade)', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('r1', 'draft')]);

    const frase = await levarParaProposta('p1', true);

    expect(db.enviarOrcamento).toHaveBeenCalledWith('r1');
    expect(db.moverEtapa).not.toHaveBeenCalled();
    expect(frase).toMatch(/marcado como Enviado/);
  });

  it('com o Enviado, move direto; sem orçamento, tenta e o banco recusa com a frase', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('e1', 'sent')]);
    await expect(levarParaProposta('p1', false, '2026-12-02')).resolves.toBeNull();
    expect(db.moverEtapa).toHaveBeenCalledWith('p1', 'proposta', '2026-12-02', undefined);

    db.orcamentosDoContato.mockResolvedValue([]);
    db.moverEtapa.mockRejectedValueOnce(new db.ProspeccaoError('Para ir para Proposta, envie o orçamento ao cliente.'));
    await expect(levarParaProposta('p1', true)).rejects.toThrow('Para ir para Proposta, envie o orçamento ao cliente.');
    expect(db.enviarOrcamento).not.toHaveBeenCalled();
  });
});

describe('move_contact_stage para Proposta com o serviço (US-0091)', () => {
  it('com o Enviado, o serviço vai junto com a etapa', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('e1', 'sent')]);
    await levarParaProposta('p1', false, undefined, 's-mvp');
    expect(db.moverEtapa).toHaveBeenCalledWith('p1', 'proposta', undefined, 's-mvp');
  });

  it('confirmando o envio do Rascunho, grava o serviço antes de enviar', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('r1', 'draft')]);
    await levarParaProposta('p1', true, undefined, 's-mvp');
    expect(db.definirServico).toHaveBeenCalledWith('p1', 's-mvp');
    expect(db.definirServico.mock.invocationCallOrder[0]).toBeLessThan(db.enviarOrcamento.mock.invocationCallOrder[0]);
  });
});

describe('mark_contact_won', () => {
  it('com o orçamento enviado, o Ganho leva o valor dele', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('e1', 'sent', 12345.67), orc('r1', 'draft', 1)]);
    expect((await orcamentoParaOGanho('p1'))?.final_total).toBe(12345.67);
  });

  it('só com Rascunho, recusa com a frase para a pessoa, antes de chamar o banco', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('r1', 'draft')]);
    await expect(orcamentoParaOGanho('p1')).rejects.toThrow('Sem orçamento enviado ao cliente, não há Ganho.');
  });

  it('sem nenhum orçamento visível (sem orcamento:ler), quem decide é o banco', async () => {
    db.orcamentosDoContato.mockResolvedValue([]);
    await expect(orcamentoParaOGanho('p1')).resolves.toBeNull();
  });
});

describe('move_contact_stage: Proposta sem volta (decisão 1)', () => {
  it('de Proposta para trás, recusa antes de chamar o banco, com a frase e o caminho', () => {
    expect(() => exigirSaidaDaProposta('Ana', 'proposta', 'qualificado')).toThrow(
      'Ana: Da Proposta, a Oportunidade só sai para Ganho ou Perda. Use mark_contact_won ou discard_contact.',
    );
  });

  it('para Ganho ou Perda, e fora de Proposta, passa', () => {
    expect(() => exigirSaidaDaProposta('Ana', 'proposta', 'ganho')).not.toThrow();
    expect(() => exigirSaidaDaProposta('Ana', 'proposta', 'descartado')).not.toThrow();
    expect(() => exigirSaidaDaProposta('Ana', 'qualificado', 'a_abordar')).not.toThrow();
  });
});

describe('mark_contact_won com mais de um Enviado (decisão 4)', () => {
  const dois = [orc('e1', 'sent', 500), orc('e2', 'sent', 900)];

  it('sem orcamento_id, recusa e lista os enviados para a pessoa escolher', async () => {
    db.orcamentosDoContato.mockResolvedValue(dois);
    const erro = orcamentoParaOGanho('p1');
    await expect(erro).rejects.toThrow(/Com mais de um orçamento enviado, escolha qual o cliente aceitou/);
    await expect(orcamentoParaOGanho('p1')).rejects.toThrow(/`e1`[\s\S]*`e2`/);
  });

  it('com orcamento_id de um Enviado, é ele (e o valor dele)', async () => {
    db.orcamentosDoContato.mockResolvedValue(dois);
    expect(await orcamentoParaOGanho('p1', 'e2')).toMatchObject({ id: 'e2', final_total: 900 });
  });

  it('com orcamento_id que não está enviado, recusa e lista os enviados', async () => {
    db.orcamentosDoContato.mockResolvedValue([...dois, orc('r1', 'draft')]);
    await expect(orcamentoParaOGanho('p1', 'r1')).rejects.toThrow(/O orçamento escolhido não está enviado ao cliente/);
  });

  it('sem orçamento visível, a escolha vai para o banco conferir', async () => {
    db.orcamentosDoContato.mockResolvedValue([]);
    await expect(orcamentoParaOGanho('p1', 'e9')).resolves.toBeNull();
  });
});

describe('get_contact: o aviso do orçamento vencido ou recusado (decisão 2)', () => {
  const contato = (stage: string) => ({ id: 'p1', stage, contact_name: 'Ana' }) as unknown as ProspectWithCompany;
  const negocioCom = (orcamentos: ContactDeal['orcamentos']) => ({ orcamento: null, projeto: null, orcamentos }) as unknown as ContactDeal;

  it('em Proposta, sem Enviado, traz o aviso e os dois caminhos', () => {
    const texto = negocio(contato('proposta'), negocioCom([{ status: 'rejected' }]));
    expect(texto).toContain('Orçamento recusado — envie uma nova versão do orçamento (pela tela) ou registre a Perda (discard_contact)');
  });

  it('com a nova versão em Rascunho, o aviso fica; com o Enviado, sai', () => {
    expect(negocio(contato('proposta'), negocioCom([{ status: 'draft', estado_da_versao_anterior: 'expired' }]))).toContain('Orçamento vencido');
    expect(negocio(contato('proposta'), negocioCom([{ status: 'sent' }]))).not.toContain('Aviso');
  });
});

describe('mark_contact_won: os outros Enviados viram Recusado (decisão de 03/12)', () => {
  it('conta os outros Enviados que o banco recusa como "outra versão aceita"', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('e1', 'sent'), orc('e2', 'sent'), orc('r1', 'draft')]);
    const ganho = await ganhoPeloOrcamento('p1', 'e2');
    expect(ganho.orcamento?.id).toBe('e2');
    expect(ganho.outrosEnviados).toBe(1);
  });

  it('com um Enviado só, nenhum outro', async () => {
    db.orcamentosDoContato.mockResolvedValue([orc('e1', 'sent')]);
    expect((await ganhoPeloOrcamento('p1')).outrosEnviados).toBe(0);
  });
});

describe('move_contact_stage: o Ganho só sai por Desfazer ou Perda (decisão de 03/12)', () => {
  it('de Ganho, recusa antes de chamar o banco, com a frase e o caminho', () => {
    expect(() => exigirSaidaDoGanho('Ana', 'ganho')).toThrow(
      'Ana: Do Ganho, a Oportunidade só sai por Desfazer ganho ou Perda. Use undo_contact_win (volta a Proposta) ou discard_contact.',
    );
  });

  it('fora de Ganho, passa', () => {
    expect(() => exigirSaidaDoGanho('Ana', 'proposta')).not.toThrow();
    expect(() => exigirSaidaDoGanho('Ana', 'descartado')).not.toThrow();
  });
});
