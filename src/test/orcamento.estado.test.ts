import { describe, expect, it } from 'vitest';
import {
  acoesDoOrcamento, dataDaqui, estadoDoOrcamento, orcamentoVigente, podeEditarNoFormulario, podeTerOrcamento,
} from '@/lib/budget/estadoDoOrcamento';
import { ACAO_DO_ORCAMENTO, ESTADO_DO_ORCAMENTO, VALIDADE_PADRAO_DIAS } from '@/lib/budget/estadoDoOrcamento.constants';

/** Estados do orçamento (US-0058). */

const { EDITAR, ENVIAR, RESPONDER, PRORROGAR, NOVA_VERSAO } = ACAO_DO_ORCAMENTO;

describe('estado', () => {
  it('lê os de antes do de-para: Ativo = Aceito, Proposta e Negociação = Enviado', () => {
    expect(estadoDoOrcamento('active')).toBe(ESTADO_DO_ORCAMENTO.ACEITO);
    expect(estadoDoOrcamento('proposal')).toBe(ESTADO_DO_ORCAMENTO.ENVIADO);
    expect(estadoDoOrcamento('negotiation')).toBe(ESTADO_DO_ORCAMENTO.ENVIADO);
    expect(estadoDoOrcamento('expired')).toBe(ESTADO_DO_ORCAMENTO.VENCIDO);
  });

  it('nasce só de Oportunidade qualificada ou Ganho (cenário 1)', () => {
    expect(podeTerOrcamento('qualificado')).toBe(true);
    expect(podeTerOrcamento('ganho')).toBe(true);
    expect(podeTerOrcamento('reuniao_feita')).toBe(false);
    expect(podeTerOrcamento(null)).toBe(false);
  });

  it('validade padrão de 15 dias', () => {
    expect(VALIDADE_PADRAO_DIAS).toBe(15);
  });

  it('a data daqui a N dias, no dia de Brasília', () => {
    // 23h de 30/11 em Brasília já é 01/12 em UTC: conta a partir de 30/11.
    expect(dataDaqui(15, new Date('2026-12-01T02:00:00Z'))).toBe('2026-12-15');
    expect(dataDaqui(1, new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
  });
});

describe('ações por estado (cenário 2c)', () => {
  it('Rascunho edita e envia; Enviado responde, prorroga e vira versão nova', () => {
    expect(acoesDoOrcamento({ status: 'draft' })).toEqual([EDITAR, ENVIAR]);
    expect(acoesDoOrcamento({ status: 'sent' })).toEqual([RESPONDER, PRORROGAR, NOVA_VERSAO]);
  });

  it('Recusado só versão nova; Vencido prorroga ou versão nova; Aceito só consulta', () => {
    expect(acoesDoOrcamento({ status: 'rejected' })).toEqual([NOVA_VERSAO]);
    expect(acoesDoOrcamento({ status: 'expired' })).toEqual([PRORROGAR, NOVA_VERSAO]);
    expect(acoesDoOrcamento({ status: 'approved' })).toEqual([]);
  });

  it('"proposal" antes do de-para aparece como Enviado sem Prorrogar; o modelo de serviço só edita', () => {
    expect(acoesDoOrcamento({ status: 'proposal' })).toEqual([RESPONDER, NOVA_VERSAO]);
    expect(acoesDoOrcamento({ status: 'proposal', is_template: true })).toEqual([EDITAR]);
  });

  it('no formulário só se edita o Rascunho, e o modelo de serviço sempre', () => {
    expect(podeEditarNoFormulario({ status: 'draft' })).toBe(true);
    expect(podeEditarNoFormulario({ status: 'sent' })).toBe(false);
    expect(podeEditarNoFormulario({ status: 'proposal', is_template: true })).toBe(true);
  });
});

describe('orçamento vigente da Oportunidade (cenário 4)', () => {
  it('o aceito, se houver; senão o mais recente que não foi recusado', () => {
    expect(orcamentoVigente([{ id: 3, status: 'sent' }, { id: 2, status: 'approved' }, { id: 1, status: 'draft' }])?.id).toBe(2);
    expect(orcamentoVigente([{ id: 3, status: 'rejected' }, { id: 2, status: 'expired' }])?.id).toBe(2);
    expect(orcamentoVigente([{ id: 1, status: 'active' }])?.id).toBe(1);
    expect(orcamentoVigente([{ id: 1, status: 'rejected' }])).toBeNull();
    expect(orcamentoVigente([])).toBeNull();
  });
});
