import { describe, expect, it } from 'vitest';
import {
  ATIVIDADES_PADRAO,
  acoesDaAtividade,
  camposDaAtualizacao,
  ehAtividadePadrao,
  lerAbaDasAtividades,
  nomeDaPadrao,
  normalizarNomeDeAtividade,
  padraoComONome,
  parametrosDaAbaDasAtividades,
  separarAtividades,
} from '@/lib/atividadesInternas';
import { AbaDasAtividades, ChaveAtividadePadrao, type ActivityType } from '@/types/atividadeInterna';

/** US-0079 — regras puras das atividades internas: padrão do Pulse × da empresa. */

const atividade = (a: Partial<ActivityType> & Pick<ActivityType, 'id' | 'name'>): ActivityType => ({
  tenant_id: 't',
  description: null,
  cost_center_id: 'cc',
  applies_to_all: true,
  is_active: true,
  atividade_padrao: null,
  created_at: '',
  updated_at: '',
  ...a,
});

describe('normalização do nome', () => {
  it('ignora maiúsculas, acentos e espaços sobrando', () => {
    expect(normalizarNomeDeAtividade('  Atestado   MÉDICO ')).toBe('atestado medico');
    expect(normalizarNomeDeAtividade('Férias')).toBe('ferias');
    expect(normalizarNomeDeAtividade('comercial')).toBe(normalizarNomeDeAtividade('Comercial'));
  });

  it('acha a padrão pelo nome, de qualquer jeito que esteja escrito', () => {
    expect(padraoComONome('atestado medico')).toBe(ChaveAtividadePadrao.ATESTADO_MEDICO);
    expect(padraoComONome('FERIAS')).toBe(ChaveAtividadePadrao.FERIAS);
    expect(padraoComONome(' marketing ')).toBe(ChaveAtividadePadrao.MARKETING);
  });

  it('nome parecido não é padrão', () => {
    expect(padraoComONome('Folga/Férias')).toBeNull();
    expect(padraoComONome('Comercial interno')).toBeNull();
  });

  it('as 5 padrão, na ordem do Pulse', () => {
    expect(ATIVIDADES_PADRAO.map((p) => p.nome)).toEqual(['Administrativo', 'Comercial', 'Marketing', 'Atestado médico', 'Férias']);
    expect(nomeDaPadrao(ChaveAtividadePadrao.FERIAS)).toBe('Férias');
  });
});

describe('separar padrão e da empresa', () => {
  const lista = [
    atividade({ id: 'f', name: 'Férias', atividade_padrao: ChaveAtividadePadrao.FERIAS }),
    atividade({ id: 'h', name: 'Hackaton' }),
    atividade({ id: 'a', name: 'Administrativo', atividade_padrao: ChaveAtividadePadrao.ADMINISTRATIVO }),
    atividade({ id: 'r', name: 'RH/DP', is_active: false }),
    atividade({ id: 'm', name: 'Marketing', atividade_padrao: ChaveAtividadePadrao.MARKETING, is_active: false }),
  ];

  it('as padrão vão na ordem do Pulse, ligadas ou não', () => {
    expect(separarAtividades(lista).padrao.map((a) => a.id)).toEqual(['a', 'm', 'f']);
  });

  it('as da empresa ficam na ordem em que vieram', () => {
    expect(separarAtividades(lista).daEmpresa.map((a) => a.id)).toEqual(['h', 'r']);
  });

  it('a chave decide, não o nome: uma "Comercial" sem chave é da empresa', () => {
    const comercialDaEmpresa = atividade({ id: 'c', name: 'Comercial' });
    expect(ehAtividadePadrao(comercialDaEmpresa)).toBe(false);
    expect(separarAtividades([comercialDaEmpresa]).daEmpresa).toHaveLength(1);
  });
});

describe('o que cada uma permite', () => {
  it('padrão: liga, muda o centro e quem lança; não renomeia nem exclui', () => {
    expect(acoesDaAtividade({ atividade_padrao: ChaveAtividadePadrao.COMERCIAL })).toEqual({
      renomear: false,
      excluir: false,
      ligar: true,
      mudarCentro: true,
      mudarQuemLanca: true,
    });
  });

  it('da empresa: tudo', () => {
    expect(Object.values(acoesDaAtividade({ atividade_padrao: null })).every(Boolean)).toBe(true);
  });

  it('salvar uma padrão manda só o centro e quem lança, nunca o nome', () => {
    const campos = camposDaAtualizacao(
      { id: 'a', name: 'Outro nome', description: 'x', cost_center_id: 'cc2', applies_to_all: false, padrao: true },
      'agora',
    );
    expect(campos).toEqual({ cost_center_id: 'cc2', applies_to_all: false, updated_at: 'agora' });
  });

  it('salvar uma da empresa manda nome e descrição também', () => {
    const campos = camposDaAtualizacao({ id: 'h', name: 'Hackathon', description: '', cost_center_id: 'cc', applies_to_all: true }, 'agora');
    expect(campos).toEqual({ cost_center_id: 'cc', applies_to_all: true, updated_at: 'agora', name: 'Hackathon', description: null });
  });
});

describe('a aba na URL (abas por decisão de 02/12/2026)', () => {
  it('sem ?aba=, ou com valor estranho, é Padrão do Pulse; ?aba=empresa é Da empresa', () => {
    expect(lerAbaDasAtividades(new URLSearchParams(''))).toBe(AbaDasAtividades.PADRAO);
    expect(lerAbaDasAtividades(new URLSearchParams('aba=outra'))).toBe(AbaDasAtividades.PADRAO);
    expect(lerAbaDasAtividades(new URLSearchParams('aba=empresa'))).toBe(AbaDasAtividades.DA_EMPRESA);
  });

  it('Padrão do Pulse não aparece na URL', () => {
    expect(parametrosDaAbaDasAtividades(AbaDasAtividades.PADRAO).toString()).toBe('');
    expect(parametrosDaAbaDasAtividades(AbaDasAtividades.DA_EMPRESA).toString()).toBe('aba=empresa');
  });
});
