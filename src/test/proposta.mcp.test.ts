import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * US-0092 no MCP da Prospecção (TD-0022: a mesma regra da tela). `move_contact_stage` para Proposta
 * só envia o Rascunho com a confirmação da pessoa; `mark_contact_won` recusa sem orçamento enviado.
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
    },
  };
});

vi.mock('../../apps/mcp-prospeccao/src/data', () => db);

import { levarParaProposta, orcamentoParaOGanho } from '../../apps/mcp-prospeccao/src/proposta';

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
    expect(db.moverEtapa).toHaveBeenCalledWith('p1', 'proposta', '2026-12-02');

    db.orcamentosDoContato.mockResolvedValue([]);
    db.moverEtapa.mockRejectedValueOnce(new db.ProspeccaoError('Para ir para Proposta, envie o orçamento ao cliente.'));
    await expect(levarParaProposta('p1', true)).rejects.toThrow('Para ir para Proposta, envie o orçamento ao cliente.');
    expect(db.enviarOrcamento).not.toHaveBeenCalled();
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
