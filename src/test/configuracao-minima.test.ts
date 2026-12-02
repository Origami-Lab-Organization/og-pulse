import { describe, expect, it } from 'vitest';
import { avaliarConfiguracao, ITENS_DE_CONFIGURACAO, montarKanban, urlsPendentes } from '@/lib/configuracoes/minimoParaFuncionar';
import { EtapaDoItem } from '@/types/configuracao';
import { hasAnyCapability } from '@/lib/access/capabilities';
import type { ContagensDeConfiguracao } from '@/types/configuracao';
import { RegimeTributario } from '@/types/regimeTributario';

/** US-0065: o mínimo para a conta funcionar é derivado do dado, nunca gravado. */

const ANO = 2026;
const ADMIN = ['configuracao:editar', 'catalogo:editar', 'integracoes:gerir'];
const podeVer = (caps: string[]) => (required: Parameters<typeof hasAnyCapability>[1]) => hasAnyCapability(caps, required);

const TUDO_PRONTO: ContagensDeConfiguracao = {
  perfis: 4,
  excecoes: 0,
  servicosCompletos: 3,
  servicosCadastrados: 3,
  precosComValor: 2,
  precosCadastrados: 2,
  financeiroVigente: 1,
  regimeTributario: RegimeTributario.SIMPLES,
  impostosInformados: true,
  centrosAtivos: 3,
  feriadosDoAno: 12,
  atividadesAtivas: 5,
  contaAzulConectada: false,
  empresaFaltando: 0,
  empresaObrigatorios: 9,
  cadastroCompleto: true,
  cadastroComecado: true,
};

const OBRIGATORIOS = [
  'cadastro', 'empresa', 'perfis', 'servicos', 'precos', 'financeiro', 'impostos', 'encargos', 'centros', 'feriados', 'atividades',
  'lembretes',
];

describe('mínimo para a conta funcionar', () => {
  it('lista fechada: 12 obrigatórios e 2 opcionais', () => {
    expect(ITENS_DE_CONFIGURACAO.filter((i) => i.obrigatorio).map((i) => i.id)).toEqual(OBRIGATORIOS);
    expect(ITENS_DE_CONFIGURACAO.filter((i) => !i.obrigatorio).map((i) => i.id)).toEqual(['excecoes', 'integracoes']);
  });

  it('todos os itens apontam para /configuracoes', () => {
    for (const item of ITENS_DE_CONFIGURACAO) expect(item.url.startsWith('/configuracoes/')).toBe(true);
  });

  it('com tudo cadastrado, a conta está pronta e nada falta', () => {
    const estado = avaliarConfiguracao(TUDO_PRONTO, podeVer(ADMIN), ANO);
    expect(estado.contaPronta).toBe(true);
    expect(estado.prontos).toBe(12);
    expect(estado.obrigatorios).toBe(12);
    expect(estado.pendentes).toEqual([]);
  });

  it('opcional não pendura a conta: sem exceção e sem integração, continua pronta', () => {
    const estado = avaliarConfiguracao({ ...TUDO_PRONTO, excecoes: 0, contaAzulConectada: false }, podeVer(ADMIN), ANO);
    expect(estado.contaPronta).toBe(true);
    expect(estado.opcionais.map((e) => e.item.id)).toEqual(['excecoes', 'integracoes']);
    expect(estado.opcionais.every((e) => !e.pronto)).toBe(true);
  });

  it('cenário 4: sem valor na tabela de preços, o item falta; com valor, passa a pronto', () => {
    const sem = avaliarConfiguracao({ ...TUDO_PRONTO, precosComValor: 0, precosCadastrados: 0 }, podeVer(ADMIN), ANO);
    expect(sem.pendentes.map((e) => e.item.id)).toEqual(['precos']);
    expect(sem.prontos).toBe(11);
    expect(sem.pendentes[0].resumo).toBe('Nenhum papel com valor/hora');

    const com = avaliarConfiguracao({ ...TUDO_PRONTO, precosComValor: 1 }, podeVer(ADMIN), ANO);
    expect(com.pendentes).toEqual([]);
    expect(com.itens.find((e) => e.item.id === 'precos')?.resumo).toBe('1 valor por hora');
  });

  it('apagar o dado devolve o item para Falta (nada é gravado)', () => {
    const antes = avaliarConfiguracao(TUDO_PRONTO, podeVer(ADMIN), ANO);
    const depois = avaliarConfiguracao({ ...TUDO_PRONTO, centrosAtivos: 0, servicosCompletos: 0, servicosCadastrados: 0 }, podeVer(ADMIN), ANO);
    expect(antes.contaPronta).toBe(true);
    expect(depois.pendentes.map((e) => e.item.id)).toEqual(['servicos', 'centros']);
  });

  it('as pendências seguem a ordem do menu, e a primeira é o "Continuar"', () => {
    const estado = avaliarConfiguracao(
      { ...TUDO_PRONTO, feriadosDoAno: 0, financeiroVigente: 0, regimeTributario: null },
      podeVer(ADMIN),
      ANO,
    );
    expect(estado.pendentes.map((e) => e.item.id)).toEqual(['financeiro', 'encargos', 'feriados']);
  });

  it('o resumo do feriado cita o ano corrente', () => {
    const vazio = avaliarConfiguracao({ ...TUDO_PRONTO, feriadosDoAno: 0 }, podeVer(ADMIN), ANO);
    expect(vazio.pendentes[0].resumo).toBe('Nenhum feriado em 2026');
    const cheio = avaliarConfiguracao(TUDO_PRONTO, podeVer(ADMIN), ANO);
    expect(cheio.itens.find((e) => e.item.id === 'feriados')?.resumo).toBe('12 feriados em 2026');
  });

  it('lembretes já nascem prontos', () => {
    const estado = avaliarConfiguracao({ ...TUDO_PRONTO }, podeVer(ADMIN), ANO);
    expect(estado.itens.find((e) => e.item.id === 'lembretes')?.pronto).toBe(true);
  });

  it('quem não tem a capacidade do item não o vê nem o conta', () => {
    const semCatalogo = avaliarConfiguracao({ ...TUDO_PRONTO, servicosCompletos: 0 }, podeVer(['configuracao:editar']), ANO);
    expect(semCatalogo.itens.some((e) => e.item.id === 'servicos')).toBe(false);
    expect(semCatalogo.itens.some((e) => e.item.id === 'integracoes')).toBe(false);
    expect(semCatalogo.obrigatorios).toBe(11);
    expect(semCatalogo.contaPronta).toBe(true);
  });

  it('urlsPendentes marca no menu só o que falta', () => {
    const estado = avaliarConfiguracao({ ...TUDO_PRONTO, precosComValor: 0 }, podeVer(ADMIN), ANO);
    expect([...urlsPendentes(estado)]).toEqual(['/configuracoes/precos']);
    expect(urlsPendentes(undefined).size).toBe(0);
  });

  it('plural e singular nos resumos', () => {
    const um = avaliarConfiguracao({ ...TUDO_PRONTO, servicosCompletos: 1, centrosAtivos: 1, perfis: 1 }, podeVer(ADMIN), ANO);
    const resumo = (id: string) => um.itens.find((e) => e.item.id === id)?.resumo;
    expect(resumo('servicos')).toBe('1 serviço ativo');
    expect(resumo('centros')).toBe('1 centro ativo');
    expect(resumo('perfis')).toBe('1 perfil');
  });

  it('kanban: três colunas na ordem A configurar, Em andamento, Pronto, só com os obrigatórios', () => {
    const colunas = montarKanban(avaliarConfiguracao(TUDO_PRONTO, podeVer(ADMIN), ANO));
    expect(colunas.map((c) => c.titulo)).toEqual(['A configurar', 'Em andamento', 'Pronto']);
    expect(colunas[2].itens).toHaveLength(12);
    expect(colunas.flatMap((c) => c.itens).some((e) => !e.item.obrigatorio)).toBe(false);
  });

  it('em andamento = começado sem chegar ao pronto: papel sem valor e serviço sem centro', () => {
    const estado = avaliarConfiguracao(
      { ...TUDO_PRONTO, precosComValor: 0, precosCadastrados: 2, servicosCompletos: 0, servicosCadastrados: 1, regimeTributario: null },
      podeVer(ADMIN),
      ANO,
    );
    const [aFazer, andamento] = montarKanban(estado);
    expect(andamento.itens.map((e) => e.item.id)).toEqual(['servicos', 'precos']);
    expect(aFazer.itens.map((e) => e.item.id)).toEqual(['encargos']);
    expect(andamento.itens[0].resumo).toBe('1 serviço sem centro de custo ou inativo');
    expect(andamento.itens[1].resumo).toBe('2 papéis sem valor/hora');
    expect(estado.pendentes.map((e) => e.item.id)).toEqual(['servicos', 'precos', 'encargos']);
  });

  it('sem nada cadastrado, o item fica em A configurar', () => {
    const estado = avaliarConfiguracao({ ...TUDO_PRONTO, precosComValor: 0, precosCadastrados: 0 }, podeVer(ADMIN), ANO);
    expect(estado.itens.find((e) => e.item.id === 'precos')?.etapa).toBe(EtapaDoItem.A_CONFIGURAR);
  });

  it('o que nasce com a conta leva a marca Padrão; o que o admin fez, não', () => {
    const estado = avaliarConfiguracao(TUDO_PRONTO, podeVer(ADMIN), ANO);
    const padrao = estado.itens.filter((e) => e.padrao).map((e) => e.item.id);
    expect(padrao).toEqual(['perfis', 'centros', 'feriados', 'atividades', 'lembretes']);
  });

  it('empresa: pronta sem campo faltando; começada com parte preenchida; vazia pede CNPJ e endereço', () => {
    const item = (c: Partial<ContagensDeConfiguracao>) =>
      avaliarConfiguracao({ ...TUDO_PRONTO, ...c }, podeVer(ADMIN), ANO).itens.find((e) => e.item.id === 'empresa')!;
    expect(item({}).resumo).toBe('Dados e endereço completos');
    expect(item({ empresaFaltando: 9 })).toMatchObject({ pronto: false, etapa: EtapaDoItem.A_CONFIGURAR, resumo: 'CNPJ e endereço' });
    expect(item({ empresaFaltando: 2 })).toMatchObject({ pronto: false, etapa: EtapaDoItem.EM_ANDAMENTO, resumo: '2 campos a preencher' });
    expect(item({ empresaFaltando: 1 }).resumo).toBe('1 campo a preencher');
  });

  it('cadastro no time: vínculo sem cargo ou valor fica em andamento', () => {
    const item = (c: Partial<ContagensDeConfiguracao>) =>
      avaliarConfiguracao({ ...TUDO_PRONTO, ...c }, podeVer(ADMIN), ANO).itens.find((e) => e.item.id === 'cadastro')!;
    expect(item({}).resumo).toBe('Cargo, vínculo e valor mensal');
    expect(item({ cadastroCompleto: false, cadastroComecado: true })).toMatchObject({
      etapa: EtapaDoItem.EM_ANDAMENTO,
      resumo: 'Falta cargo ou valor mensal',
    });
    expect(item({ cadastroCompleto: false, cadastroComecado: false })).toMatchObject({
      etapa: EtapaDoItem.A_CONFIGURAR,
      resumo: 'Vínculo e valor mensal',
    });
  });

  it('encargos e impostos: sem regime ou sem alíquota, o item falta', () => {
    const estado = avaliarConfiguracao({ ...TUDO_PRONTO, regimeTributario: null, impostosInformados: false }, podeVer(ADMIN), ANO);
    const resumo = (id: string) => estado.itens.find((e) => e.item.id === id)?.resumo;
    expect(estado.pendentes.map((e) => e.item.id)).toEqual(['impostos', 'encargos']);
    expect(resumo('encargos')).toBe('Escolha o regime tributário');
    expect(resumo('impostos')).toBe('Informe a alíquota do mês');
  });
});
