import { describe, expect, it } from 'vitest';
import { motivoParaNaoOrcar, servicoDoNovoOrcamento } from '@/lib/budget/salvarOrcamento';
import { stageUpdate } from '@/lib/prospecting/transitions';
import {
  pedeServico,
  rotuloDoServicoDaOportunidade,
  servicoSugerido,
  servicoTravadoPeloOrcamento,
  servicosParaEscolher,
} from '@/lib/prospecting/servicoDaOportunidade';
import { advanceModeFor } from '@/types/prospect';
import type { CompanyFit } from '@/types/receita';
import type { Service } from '@/types/service';
import type { ServiceLine } from '@/types/serviceLine';

/** US-0091 — as regras do serviço da Oportunidade (as mesmas do banco, 20261203170000). */

const linha = (id: string, name: string, isActive = true) => ({ id, name, isActive }) as ServiceLine;
const servico = (id: string, name: string, serviceLineId: string, isActive = true) =>
  ({ id, name, serviceLineId, isActive }) as Service;

const LINHAS = [linha('l-studio', 'Studio de Produto'), linha('l-fomento', 'Fomento'), linha('l-velha', 'Antiga', false)];
const SERVICOS = [
  servico('s-mvp', 'MVP', 'l-studio'),
  servico('s-lei', 'Lei do Bem', 'l-fomento'),
  servico('s-off', 'Desligado', 'l-studio', false),
  servico('s-velho', 'Da linha antiga', 'l-velha'),
];

const fit = (serviceId: string, nota: number): CompanyFit => ({ frente: 'studio', serviceId, rotulo: serviceId, nota, motivos: [] });

describe('qualificar pede o serviço (Cenário 1)', () => {
  it('entrar em Oportunidade qualificada ou Ganho sem serviço pede; com serviço, não', () => {
    expect(pedeServico('reuniao_feita', 'qualificado', null)).toBe(true);
    expect(pedeServico('reuniao_feita', 'ganho', undefined)).toBe(true);
    expect(pedeServico('qualificado', 'ganho', null)).toBe(true);
    expect(pedeServico('reuniao_feita', 'qualificado', 's-mvp')).toBe(false);
  });

  it('Perda não pede; voltar de Ganho ou Perda é correção; corrigir o Ganho não pede', () => {
    expect(pedeServico('qualificado', 'descartado', null)).toBe(false);
    expect(pedeServico('ganho', 'qualificado', null)).toBe(false);
    expect(pedeServico('descartado', 'qualificado', null)).toBe(false);
    expect(pedeServico('ganho', 'ganho', null)).toBe(false);
  });

  it('avançar para Oportunidade qualificada abre a escolha do serviço', () => {
    expect(advanceModeFor('qualificado')).toBe('qualify');
  });

  it('a etapa e o serviço vão no mesmo UPDATE, na tela e no MCP', () => {
    expect(stageUpdate('qualificado', 's-mvp')).toEqual({ stage: 'qualificado', service_id: 's-mvp' });
    expect(stageUpdate('a_abordar')).toEqual({ stage: 'a_abordar' });
  });
});

describe('os serviços que se escolhem', () => {
  it('só os ativos em linha ativa, como "Linha › Serviço", em ordem', () => {
    expect(servicosParaEscolher(SERVICOS, LINHAS).map((o) => o.rotulo)).toEqual(['Fomento › Lei do Bem', 'Studio de Produto › MVP']);
  });

  it('o serviço atual fica na lista mesmo desativado, marcado', () => {
    const opcoes = servicosParaEscolher(SERVICOS, LINHAS, 's-off');
    expect(opcoes.find((o) => o.id === 's-off')).toMatchObject({ desativado: true });
  });

  it('o rótulo do serviço da Oportunidade', () => {
    expect(rotuloDoServicoDaOportunidade('s-lei', SERVICOS, LINHAS)).toBe('Fomento › Lei do Bem');
    expect(rotuloDoServicoDaOportunidade(null, SERVICOS, LINHAS)).toBeNull();
  });
});

describe('o de maior fit já vem escolhido (Cenário 2)', () => {
  it('é o serviço de maior nota', () => {
    expect(servicoSugerido([fit('s-mvp', 40), fit('s-lei', 72)])).toBe('s-lei');
  });

  it('sem nota de fit, vem vazio', () => {
    expect(servicoSugerido(null)).toBe('');
    expect(servicoSugerido([])).toBe('');
  });

  it('abaixo de 20 nenhum serviço se destaca (ADR-0055), e vem vazio', () => {
    expect(servicoSugerido([fit('s-mvp', 15), fit('s-lei', 10)])).toBe('');
  });
});

describe('o orçamento segue o serviço da Oportunidade (Cenário 3)', () => {
  it('o serviço trava com orçamento Enviado, Vencido ou Aceito que tem serviço', () => {
    expect(servicoTravadoPeloOrcamento([{ status: 'sent', service_id: 's-mvp' }])).toBe(true);
    expect(servicoTravadoPeloOrcamento([{ status: 'expired', service_id: 's-mvp' }])).toBe(true);
    expect(servicoTravadoPeloOrcamento([{ status: 'approved', service_id: 's-mvp' }])).toBe(true);
  });

  it('Rascunho e Recusado não travam; orçamento antigo sem serviço também não', () => {
    expect(servicoTravadoPeloOrcamento([{ status: 'draft', service_id: 's-mvp' }, { status: 'rejected', service_id: 's-lei' }])).toBe(false);
    expect(servicoTravadoPeloOrcamento([{ status: 'sent', service_id: null }])).toBe(false);
  });

  it('orçamento novo só de Oportunidade qualificada com serviço', () => {
    expect(motivoParaNaoOrcar(false, { stage: 'reuniao_feita', service_id: 's-mvp' })).toBe('O orçamento nasce de uma Oportunidade qualificada');
    expect(motivoParaNaoOrcar(false, { stage: 'qualificado', service_id: null })).toBe(
      'Escolha o serviço da Oportunidade antes de criar o orçamento',
    );
    expect(motivoParaNaoOrcar(false, { stage: 'ganho', service_id: 's-mvp' })).toBeNull();
    expect(motivoParaNaoOrcar(true, { stage: 'qualificado', service_id: null })).toBeNull();
  });

  it('o orçamento novo nasce com o serviço da Oportunidade; o que já existe fica com o gravado', () => {
    expect(servicoDoNovoOrcamento(false, { service_id: 's-mvp' })).toBe('s-mvp');
    expect(servicoDoNovoOrcamento(false, null)).toBeNull();
    expect(servicoDoNovoOrcamento(true, { service_id: 's-mvp' })).toBeNull();
  });
});
