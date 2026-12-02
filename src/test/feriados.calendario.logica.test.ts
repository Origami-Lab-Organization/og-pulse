import { describe, expect, it } from 'vitest';
import type { Holiday } from '@/types/holiday';
import { AcaoDoDia, TipoDoDia, type DiaDoCalendario, type MesDoCalendario } from '@/types/feriadosCalendario';
import {
  acaoResolveNoLugar,
  diaVizinho,
  focoInicial,
  gruposDeAcoes,
  linhasDoTooltip,
  montarCalendarioDoAno,
  novoAvulsoNoDia,
  registrosDoAno,
  rotuloDoDia,
  subtituloDoDia,
  textoDosTotais,
  tipoDoFeriado,
  tituloDoDia,
  totaisDoAno,
} from '@/lib/configuracoes/calendarioDoAno';

/** US-0078 — a montagem do calendário do ano, as ações por tipo de dia e a contagem de dias úteis. */

const feriado = (f: Partial<Holiday> & Pick<Holiday, 'id' | 'name'>): Holiday => ({
  tenant_id: 't',
  holiday_type: 'floating',
  fixed_day: null,
  fixed_month: null,
  specific_date: null,
  reference_year: 2027,
  is_active: true,
  feriado_nacional: null,
  created_at: '',
  updated_at: '',
  ...f,
});

const TIRADENTES = feriado({ id: 'tir', name: 'Tiradentes', specific_date: '2027-04-21', feriado_nacional: 'tiradentes' });
const CORPUS_TROCADO = feriado({ id: 'cor', name: 'Corpus Christi', specific_date: '2027-05-28', feriado_nacional: 'corpus_christi' });
const FINADOS_DESLIGADO = feriado({ id: 'fin', name: 'Finados', specific_date: '2027-11-02', feriado_nacional: 'finados', is_active: false });
const FOLGA = feriado({ id: 'fol', name: 'Folga da equipe', holiday_type: 'one_time', specific_date: '2027-04-30', reference_year: null });
const CIDADE = feriado({ id: 'cid', name: 'Aniversário da cidade', holiday_type: 'fixed', fixed_day: 13, fixed_month: 6, reference_year: null });
const FERIADOS = [TIRADENTES, CORPUS_TROCADO, FINADOS_DESLIGADO, FOLGA, CIDADE];

const HOJE = new Date(2027, 6, 15);
const meses = (ano = 2027, lista: Holiday[] = FERIADOS) => montarCalendarioDoAno(lista, ano, HOJE);
const diasDo = (mes: MesDoCalendario) => mes.semanas.flat().filter((d): d is DiaDoCalendario => d !== null);
const dia = (iso: string, lista: Holiday[] = FERIADOS): DiaDoCalendario => {
  const [ano, mes] = iso.split('-').map(Number);
  return diasDo(montarCalendarioDoAno(lista, ano, HOJE)[mes - 1]).find((d) => d.iso === iso)!;
};
/** As ações do dia, sem os grupos: serve aos dias com um registro ou nenhum. */
const acoesDoDia = (d: DiaDoCalendario) => gruposDeAcoes(d).flatMap((g) => g.acoes);
const idsDoDia = (d: DiaDoCalendario) => d.registros.map((r) => r.feriado.id);

describe('montagem do calendário do ano', () => {
  it('12 meses, de janeiro a dezembro, com todos os dias do mês', () => {
    const ano = meses();
    expect(ano.map((m) => m.nome)).toEqual([
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ]);
    expect(ano.map((m) => diasDo(m).length)).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  });

  it('o dia 1 cai na coluna do dia da semana dele, com casas vazias antes', () => {
    // 1º/01/2027 é sexta (coluna 5); 1º/08/2027 é domingo (coluna 0).
    const [janeiro, , , , , , , agosto] = meses();
    expect(janeiro.semanas[0].slice(0, 5)).toEqual([null, null, null, null, null]);
    expect(janeiro.semanas[0][5]?.iso).toBe('2027-01-01');
    expect(agosto.semanas[0][0]?.iso).toBe('2027-08-01');
  });

  it('toda semana tem 7 casas, e a última fecha com vazias depois do último dia', () => {
    const janeiro = meses()[0];
    expect(janeiro.semanas.every((s) => s.length === 7)).toBe(true);
    // 31/01/2027 é domingo: a última semana tem o 31 e mais seis vazias.
    expect(janeiro.semanas.at(-1)).toEqual([expect.objectContaining({ iso: '2027-01-31' }), null, null, null, null, null, null]);
  });

  it('ano bissexto: fevereiro de 2028 tem 29 dias; o de 2027, 28', () => {
    expect(diasDo(meses(2028, [])[1])).toHaveLength(29);
    expect(diasDo(meses(2028, [])[1]).at(-1)?.iso).toBe('2028-02-29');
    expect(diasDo(meses(2027, [])[1])).toHaveLength(28);
  });

  it('marca cada tipo: nacional, dia trocado, desligado, avulso, fim de semana e dia útil', () => {
    expect(dia('2027-04-21').tipo).toBe(TipoDoDia.NACIONAL);
    expect(dia('2027-05-28').tipo).toBe(TipoDoDia.NACIONAL_TROCADO);
    expect(dia('2027-11-02').tipo).toBe(TipoDoDia.DESLIGADO);
    expect(dia('2027-04-30').tipo).toBe(TipoDoDia.AVULSO);
    expect(dia('2027-06-13').tipo).toBe(TipoDoDia.AVULSO);
    expect(dia('2027-07-17').tipo).toBe(TipoDoDia.FIM_DE_SEMANA);
    expect(dia('2027-07-18').tipo).toBe(TipoDoDia.FIM_DE_SEMANA);
    expect(dia('2027-07-15').tipo).toBe(TipoDoDia.UTIL);
  });

  it('feriado da cidade fixo aparece em todo ano; folga pontual, só no ano dela', () => {
    expect(dia('2028-06-13').tipo).toBe(TipoDoDia.AVULSO);
    expect(dia('2028-04-28').tipo).toBe(TipoDoDia.UTIL);
  });

  it('nacional com o dia trocado guarda "era dd/mm"; o do dia certo, não', () => {
    expect(dia('2027-05-28').registros[0].era).toBe('27/05');
    expect(dia('2027-04-21').registros[0].era).toBeNull();
    expect(dia('2027-05-27').tipo).toBe(TipoDoDia.UTIL);
  });

  it('hoje é marcado só no dia de hoje', () => {
    expect(dia('2027-07-15').hoje).toBe(true);
    expect(diasDo(meses()[6]).filter((d) => d.hoje)).toHaveLength(1);
  });

  it('dois no mesmo dia: o nacional ligado vem antes do avulso, e o avulso antes do desligado', () => {
    const avulsoNoTiradentes = feriado({ id: 'x', name: 'Folga', holiday_type: 'one_time', specific_date: '2027-04-21' });
    const doTiradentes = registrosDoAno([avulsoNoTiradentes, TIRADENTES], 2027).get('2027-04-21')!;
    expect(doTiradentes.map((r) => r.feriado.id)).toEqual(['tir', 'x']);
    const avulsoNoFinados = feriado({ id: 'y', name: 'Folga', holiday_type: 'one_time', specific_date: '2027-11-02' });
    const doFinados = registrosDoAno([FINADOS_DESLIGADO, avulsoNoFinados], 2027).get('2027-11-02')!;
    expect(doFinados.map((r) => r.feriado.id)).toEqual(['y', 'fin']);
  });

  it('o tipo vem do feriado: sem chave é avulso; desligado vence o dia trocado', () => {
    expect(tipoDoFeriado(FOLGA)).toBe(TipoDoDia.AVULSO);
    expect(tipoDoFeriado({ ...CORPUS_TROCADO, is_active: false })).toBe(TipoDoDia.DESLIGADO);
  });
});

describe('nome acessível, tooltip e cabeçalho das ações', () => {
  it('nome completo do dia, como o leitor de tela lê', () => {
    expect(dia('2027-04-21').rotulo).toBe('quarta, 21 de abril de 2027, Tiradentes, feriado nacional');
    expect(dia('2027-05-28').rotulo).toBe('sexta, 28 de maio de 2027, Corpus Christi, feriado nacional com o dia trocado, era 27/05');
    expect(dia('2027-11-02').rotulo).toBe('terça, 2 de novembro de 2027, Finados, feriado nacional desligado');
    expect(dia('2027-04-30').rotulo).toBe('sexta, 30 de abril de 2027, Folga da equipe, folga ou feriado da cidade');
    expect(dia('2027-07-15').rotulo).toBe('quinta, 15 de julho de 2027, dia útil, hoje');
    expect(dia('2027-07-17').rotulo).toBe('sábado, 17 de julho de 2027, fim de semana');
  });

  it('rotuloDoDia junta só as partes que existem', () => {
    expect(rotuloDoDia({ data: new Date(2027, 0, 4), registros: [], tipo: TipoDoDia.UTIL, hoje: false })).toBe(
      'segunda, 4 de janeiro de 2027, dia útil',
    );
  });

  it('tooltip: nome, "era dd/mm" e "desligado"; sem feriado, nenhum', () => {
    expect(linhasDoTooltip(dia('2027-04-21'))).toEqual(['Tiradentes']);
    expect(linhasDoTooltip(dia('2027-05-28'))).toEqual(['Corpus Christi · era 27/05']);
    expect(linhasDoTooltip(dia('2027-11-02'))).toEqual(['Finados · desligado']);
    expect(linhasDoTooltip(dia('2027-07-15'))).toEqual([]);
  });

  it('título e subtítulo das ações do dia', () => {
    expect(tituloDoDia(dia('2027-04-21'))).toBe('Tiradentes');
    expect(subtituloDoDia(dia('2027-04-21'))).toBe('quarta, 21/04/2027');
    expect(subtituloDoDia(dia('2027-05-28'))).toBe('sexta, 28/05/2027 · era 27/05');
    expect(tituloDoDia(dia('2027-07-15'))).toBe('quinta, 15/07/2027');
    expect(subtituloDoDia(dia('2027-07-15'))).toBe('Dia útil');
  });
});

describe('ações por tipo de dia', () => {
  it('nacional: Trocar o dia e Desligar; desligado: Trocar o dia e Ligar', () => {
    expect(acoesDoDia(dia('2027-04-21'))).toEqual([AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.DESLIGAR]);
    expect(acoesDoDia(dia('2027-05-28'))).toEqual([AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.DESLIGAR]);
    expect(acoesDoDia(dia('2027-11-02'))).toEqual([AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.LIGAR]);
  });

  it('dia útil: Criar folga e Criar feriado da cidade; fim de semana, só o feriado da cidade', () => {
    expect(acoesDoDia(dia('2027-07-15'))).toEqual([AcaoDoDia.CRIAR_FOLGA, AcaoDoDia.CRIAR_FERIADO_DA_CIDADE]);
    expect(acoesDoDia(dia('2027-07-17'))).toEqual([AcaoDoDia.CRIAR_FERIADO_DA_CIDADE]);
  });

  it('folga ou feriado da cidade: Editar e Remover', () => {
    expect(acoesDoDia(dia('2027-04-30'))).toEqual([AcaoDoDia.EDITAR, AcaoDoDia.REMOVER]);
  });

  it('só Desligar e Ligar resolvem ali mesmo; as outras abrem diálogo', () => {
    expect(acaoResolveNoLugar(AcaoDoDia.DESLIGAR)).toBe(true);
    expect(acaoResolveNoLugar(AcaoDoDia.LIGAR)).toBe(true);
    expect(acaoResolveNoLugar(AcaoDoDia.TROCAR_O_DIA)).toBe(false);
    expect(acaoResolveNoLugar(AcaoDoDia.REMOVER)).toBe(false);
  });

  it('criar a partir do dia: folga pontual na data; feriado da cidade fixo no dia e mês', () => {
    expect(novoAvulsoNoDia(AcaoDoDia.CRIAR_FOLGA, new Date(2027, 6, 15))).toEqual({
      titulo: 'Nova folga',
      valores: { name: '', holiday_type: 'one_time', specific_date: '2027-07-15' },
    });
    expect(novoAvulsoNoDia(AcaoDoDia.CRIAR_FERIADO_DA_CIDADE, new Date(2027, 6, 15))).toEqual({
      titulo: 'Novo feriado da cidade',
      valores: { name: '', holiday_type: 'fixed', fixed_day: 15, fixed_month: 7 },
    });
  });
});

describe('dois registros no mesmo dia: os dois ficam alcançáveis', () => {
  // Folga pontual criada no dia do Tiradentes (ou o Tiradentes trocado para a data dela).
  const FOLGA_NO_TIRADENTES = feriado({ id: 'fnt', name: 'Emenda', holiday_type: 'one_time', specific_date: '2027-04-21', reference_year: null });
  // Feriado da cidade fixo que cai no dia de um nacional.
  const CIDADE_NO_TIRADENTES = feriado({ id: 'cnt', name: 'Padroeiro', holiday_type: 'fixed', fixed_day: 21, fixed_month: 4, reference_year: null });
  // Avulso no dia do Finados desligado.
  const AVULSO_NO_FINADOS = feriado({ id: 'anf', name: 'Ponte', holiday_type: 'one_time', specific_date: '2027-11-02', reference_year: null });
  const LISTA = [FOLGA_NO_TIRADENTES, TIRADENTES, FINADOS_DESLIGADO, AVULSO_NO_FINADOS];

  it('o dia guarda os dois registros, e a cor continua pela prioridade', () => {
    expect(idsDoDia(dia('2027-04-21', LISTA))).toEqual(['tir', 'fnt']);
    expect(dia('2027-04-21', LISTA).tipo).toBe(TipoDoDia.NACIONAL);
    expect(idsDoDia(dia('2027-11-02', LISTA))).toEqual(['anf', 'fin']);
    expect(dia('2027-11-02', LISTA).tipo).toBe(TipoDoDia.AVULSO);
  });

  it('feriado da cidade fixo no dia de um nacional também fica no dia', () => {
    expect(idsDoDia(dia('2027-04-21', [CIDADE_NO_TIRADENTES, TIRADENTES]))).toEqual(['tir', 'cnt']);
  });

  it('nacional com a folga: as ações de cada um, agrupadas pelo registro', () => {
    const grupos = gruposDeAcoes(dia('2027-04-21', LISTA));
    expect(grupos.map((g) => [g.registro?.feriado.id, g.acoes])).toEqual([
      ['tir', [AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.DESLIGAR]],
      ['fnt', [AcaoDoDia.EDITAR, AcaoDoDia.REMOVER]],
    ]);
  });

  it('nacional desligado com um avulso: o avulso não esconde Ligar e Trocar o dia do nacional', () => {
    const grupos = gruposDeAcoes(dia('2027-11-02', LISTA));
    expect(grupos.map((g) => [g.registro?.feriado.id, g.acoes])).toEqual([
      ['anf', [AcaoDoDia.EDITAR, AcaoDoDia.REMOVER]],
      ['fin', [AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.LIGAR]],
    ]);
  });

  it('sem registro, um grupo só, com as ações de criar no dia', () => {
    expect(gruposDeAcoes(dia('2027-07-15', LISTA))).toEqual([
      { registro: null, acoes: [AcaoDoDia.CRIAR_FOLGA, AcaoDoDia.CRIAR_FERIADO_DA_CIDADE] },
    ]);
  });

  it('tooltip e nome acessível trazem os dois nomes; o título das ações é a data', () => {
    const doDia = dia('2027-04-21', LISTA);
    expect(linhasDoTooltip(doDia)).toEqual(['Tiradentes', 'Emenda']);
    expect(linhasDoTooltip(dia('2027-11-02', LISTA))).toEqual(['Ponte', 'Finados · desligado']);
    expect(doDia.rotulo).toBe('quarta, 21 de abril de 2027, Tiradentes, feriado nacional; Emenda, folga ou feriado da cidade');
    expect(tituloDoDia(doDia)).toBe('quarta, 21/04/2027');
    expect(subtituloDoDia(doDia)).toBeNull();
  });

  it('o total conta os dois, e os dois estão na tela', () => {
    expect(totaisDoAno(LISTA, 2027)).toMatchObject({ feriados: 1, folgas: 2 });
  });
});

describe('dias úteis e totais do ano', () => {
  it('sem feriado, dias úteis são as segundas a sextas do ano', () => {
    expect(totaisDoAno([], 2027)).toEqual({ feriados: 0, folgas: 0, diasUteis: 261 });
    expect(totaisDoAno([], 2028)).toEqual({ feriados: 0, folgas: 0, diasUteis: 260 });
  });

  it('feriado ligado em dia útil sai da conta; desligado, em fim de semana ou de outro ano, não', () => {
    // Tiradentes (qua), Corpus trocado (sex), folga (sex) saem; Finados desligado não conta;
    // o aniversário da cidade (13/06/2027) é domingo.
    expect(totaisDoAno(FERIADOS, 2027)).toEqual({ feriados: 2, folgas: 2, diasUteis: 258 });
    const deOutroAno = feriado({ id: 'z', name: 'Pontual', holiday_type: 'one_time', specific_date: '2028-03-01' });
    expect(totaisDoAno([deOutroAno], 2027).diasUteis).toBe(261);
  });

  it('o texto da barra, no singular e no plural', () => {
    expect(textoDosTotais({ feriados: 14, folgas: 1, diasUteis: 249 })).toBe('14 feriados · 1 folga · 249 dias úteis');
    expect(textoDosTotais({ feriados: 1, folgas: 0, diasUteis: 1 })).toBe('1 feriado · 0 folgas · 1 dia útil');
  });
});

describe('teclado', () => {
  it('setas: ±1 dia na linha, ±7 na coluna; atravessam o mês', () => {
    expect(diaVizinho('2027-04-21', 'ArrowRight', 2027)).toBe('2027-04-22');
    expect(diaVizinho('2027-04-21', 'ArrowLeft', 2027)).toBe('2027-04-20');
    expect(diaVizinho('2027-04-21', 'ArrowDown', 2027)).toBe('2027-04-28');
    expect(diaVizinho('2027-04-21', 'ArrowUp', 2027)).toBe('2027-04-14');
    expect(diaVizinho('2027-04-30', 'ArrowRight', 2027)).toBe('2027-05-01');
  });

  it('não sai do ano, e outra tecla não é de navegação', () => {
    expect(diaVizinho('2027-01-03', 'ArrowUp', 2027)).toBe('2027-01-01');
    expect(diaVizinho('2027-12-30', 'ArrowDown', 2027)).toBe('2027-12-31');
    expect(diaVizinho('2027-04-21', 'Enter', 2027)).toBeNull();
  });

  it('o foco começa hoje, no ano de hoje; nos outros, em 1º de janeiro', () => {
    expect(focoInicial(2027, HOJE)).toBe('2027-07-15');
    expect(focoInicial(2028, HOJE)).toBe('2028-01-01');
  });
});
