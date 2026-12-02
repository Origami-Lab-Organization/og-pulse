import { addDays, format, parseISO } from 'date-fns';
import type { Holiday } from '@/types/holiday';
import { MONTH_NAMES } from '@/types/holiday';
import { AcaoDoDia, TipoDoDia } from '@/types/feriadosCalendario';
import type {
  DiaDoCalendario,
  GrupoDeAcoesDoDia,
  MesDoCalendario,
  NovoAvulsoNoDia,
  RegistroDoDia,
  TotaisDoAno,
} from '@/types/feriadosCalendario';
import { countWorkingDays } from '@/lib/workingDays';
import { pluralize } from '@/lib/pluralize';
import { feriadosDoAno } from './feriadosDoAno';
import { dataOriginalSeMovido } from './feriadosNacionais';

/**
 * O calendário do ano inteiro de Feriados e folgas (US-0078): os 12 meses em semanas de domingo a
 * sábado, cada dia com o tipo (cor), o nome acessível e as ações do clique.
 *
 * Folga e feriado da cidade não se distinguem no dado (os dois são avulsos da conta): têm a mesma
 * cor e as mesmas ações. Quem os separa é o título do formulário ao criar.
 */

const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export const ROTULO_DO_TIPO: Record<TipoDoDia, string> = {
  [TipoDoDia.NACIONAL]: 'feriado nacional',
  [TipoDoDia.NACIONAL_TROCADO]: 'feriado nacional com o dia trocado',
  [TipoDoDia.AVULSO]: 'folga ou feriado da cidade',
  [TipoDoDia.DESLIGADO]: 'feriado nacional desligado',
  [TipoDoDia.FIM_DE_SEMANA]: 'fim de semana',
  [TipoDoDia.UTIL]: 'dia útil',
};

export const ROTULO_DA_ACAO: Record<AcaoDoDia, string> = {
  [AcaoDoDia.TROCAR_O_DIA]: 'Trocar o dia',
  [AcaoDoDia.DESLIGAR]: 'Desligar',
  [AcaoDoDia.LIGAR]: 'Ligar',
  [AcaoDoDia.CRIAR_FOLGA]: 'Criar folga',
  [AcaoDoDia.CRIAR_FERIADO_DA_CIDADE]: 'Criar feriado da cidade',
  [AcaoDoDia.EDITAR]: 'Editar',
  [AcaoDoDia.REMOVER]: 'Remover',
};

const ACOES_POR_TIPO: Record<TipoDoDia, AcaoDoDia[]> = {
  [TipoDoDia.NACIONAL]: [AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.DESLIGAR],
  [TipoDoDia.NACIONAL_TROCADO]: [AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.DESLIGAR],
  [TipoDoDia.DESLIGADO]: [AcaoDoDia.TROCAR_O_DIA, AcaoDoDia.LIGAR],
  [TipoDoDia.AVULSO]: [AcaoDoDia.EDITAR, AcaoDoDia.REMOVER],
  [TipoDoDia.UTIL]: [AcaoDoDia.CRIAR_FOLGA, AcaoDoDia.CRIAR_FERIADO_DA_CIDADE],
  /** Folga em fim de semana não muda nada; o feriado da cidade, fixo, pode cair num sábado. */
  [TipoDoDia.FIM_DE_SEMANA]: [AcaoDoDia.CRIAR_FERIADO_DA_CIDADE],
};

/**
 * Dois feriados no mesmo dia: o nacional ligado marca o dia (a cor) e vem primeiro; depois o avulso;
 * o desligado por último. Todos continuam no dia, cada um com as próprias ações.
 */
const PRIORIDADE: Record<TipoDoDia, number> = {
  [TipoDoDia.NACIONAL]: 0,
  [TipoDoDia.NACIONAL_TROCADO]: 0,
  [TipoDoDia.AVULSO]: 1,
  [TipoDoDia.DESLIGADO]: 2,
  [TipoDoDia.FIM_DE_SEMANA]: 3,
  [TipoDoDia.UTIL]: 3,
};

/** Setas: ±1 dia na linha, ±7 (a mesma coluna da semana) para cima e para baixo. */
const PASSO_DA_TECLA: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export const isoDoDia = (data: Date): string => format(data, 'yyyy-MM-dd');

export const eraDoFeriado = (feriado: Holiday): string | null =>
  dataOriginalSeMovido(feriado.feriado_nacional, feriado.reference_year, feriado.specific_date);

export function tipoDoFeriado(feriado: Holiday): TipoDoDia {
  if (!feriado.feriado_nacional) return TipoDoDia.AVULSO;
  if (!feriado.is_active) return TipoDoDia.DESLIGADO;
  return eraDoFeriado(feriado) ? TipoDoDia.NACIONAL_TROCADO : TipoDoDia.NACIONAL;
}

export const registroDoFeriado = (feriado: Holiday): RegistroDoDia => ({
  feriado,
  tipo: tipoDoFeriado(feriado),
  era: eraDoFeriado(feriado),
});

const pelaPrioridade = (a: RegistroDoDia, b: RegistroDoDia) => PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo];

/**
 * Os feriados e folgas de cada dia do ano, pela prioridade. Um dia pode ter mais de um (o nacional
 * trocado para a data de uma folga, a folga criada no dia de um nacional): nenhum some da tela.
 */
export function registrosDoAno(holidays: readonly Holiday[], ano: number): Map<string, RegistroDoDia[]> {
  const registros = new Map<string, RegistroDoDia[]>();
  for (const { feriado, data } of feriadosDoAno(holidays, ano)) {
    const iso = isoDoDia(data);
    registros.set(iso, [...(registros.get(iso) ?? []), registroDoFeriado(feriado)]);
  }
  for (const doDia of registros.values()) doDia.sort(pelaPrioridade);
  return registros;
}

const ehFimDeSemana = (data: Date) => data.getDay() % 6 === 0;

function tipoDoDia(data: Date, registros: readonly RegistroDoDia[]): TipoDoDia {
  if (registros.length) return registros[0].tipo;
  return ehFimDeSemana(data) ? TipoDoDia.FIM_DE_SEMANA : TipoDoDia.UTIL;
}

/** "quarta, 21 de abril de 2027". */
export function dataPorExtenso(data: Date): string {
  const mes = MONTH_NAMES[data.getMonth()].toLowerCase();
  return `${DIAS_DA_SEMANA[data.getDay()]}, ${data.getDate()} de ${mes} de ${data.getFullYear()}`;
}

/** "quarta, 21/04/2027": o subtítulo das ações do dia. */
export function dataCurta(data: Date): string {
  return `${DIAS_DA_SEMANA[data.getDay()]}, ${format(data, 'dd/MM/yyyy')}`;
}

/** "Tiradentes, feriado nacional" (+ ", era dd/MM"): um registro no nome acessível do dia. */
function rotuloDoRegistro(registro: RegistroDoDia): string {
  const partes = [registro.feriado.name, ROTULO_DO_TIPO[registro.tipo]];
  if (registro.era) partes.push(`era ${registro.era}`);
  return partes.join(', ');
}

/**
 * "quarta, 21 de abril de 2027, Tiradentes, feriado nacional" (+ ", hoje"). Com mais de um registro
 * no dia, todos entram, separados por "; ".
 */
export function rotuloDoDia(dia: Pick<DiaDoCalendario, 'data' | 'registros' | 'tipo' | 'hoje'>): string {
  const doDia = dia.registros.length ? dia.registros.map(rotuloDoRegistro).join('; ') : ROTULO_DO_TIPO[dia.tipo];
  const partes = [dataPorExtenso(dia.data), doDia];
  if (dia.hoje) partes.push('hoje');
  return partes.join(', ');
}

export function montarDia(data: Date, registrosDoAno: Map<string, RegistroDoDia[]>, hojeIso: string): DiaDoCalendario {
  const iso = isoDoDia(data);
  const registros = registrosDoAno.get(iso) ?? [];
  const base = { iso, data, tipo: tipoDoDia(data, registros), registros, hoje: iso === hojeIso };
  return { ...base, rotulo: rotuloDoDia(base) };
}

/** As semanas de um mês: o deslocamento do dia 1 vira casas vazias, e a última semana fecha em 7. */
export function montarMes(
  ano: number,
  indice: number,
  marcas: Map<string, RegistroDoDia[]>,
  hojeIso: string,
): MesDoCalendario {
  const total = new Date(ano, indice + 1, 0).getDate();
  const casas: (DiaDoCalendario | null)[] = Array.from({ length: new Date(ano, indice, 1).getDay() }, () => null);
  for (let d = 1; d <= total; d++) casas.push(montarDia(new Date(ano, indice, d), marcas, hojeIso));
  while (casas.length % 7 !== 0) casas.push(null);
  const semanas: (DiaDoCalendario | null)[][] = [];
  for (let i = 0; i < casas.length; i += 7) semanas.push(casas.slice(i, i + 7));
  return { indice, nome: MONTH_NAMES[indice], semanas };
}

export function montarCalendarioDoAno(holidays: readonly Holiday[], ano: number, hoje: Date = new Date()): MesDoCalendario[] {
  const marcas = registrosDoAno(holidays, ano);
  const hojeIso = isoDoDia(hoje);
  return MONTH_NAMES.map((_, indice) => montarMes(ano, indice, marcas, hojeIso));
}

/**
 * As ações do dia, agrupadas por registro: cada feriado ou folga do dia tem as suas (o nacional,
 * Trocar o dia e Desligar/Ligar; o avulso, Editar e Remover). Sem registro, as de criar no dia.
 */
export function gruposDeAcoes(dia: Pick<DiaDoCalendario, 'tipo' | 'registros'>): GrupoDeAcoesDoDia[] {
  if (!dia.registros.length) return [{ registro: null, acoes: ACOES_POR_TIPO[dia.tipo] }];
  return dia.registros.map((registro) => ({ registro, acoes: ACOES_POR_TIPO[registro.tipo] }));
}

/** Feriados (nacionais ligados), folgas (avulsos) e dias úteis do ano: seg–sex menos os feriados ligados. */
export function totaisDoAno(holidays: readonly Holiday[], ano: number): TotaisDoAno {
  const ligados = feriadosDoAno(holidays, ano)
    .map(({ feriado }) => feriado)
    .filter((feriado) => feriado.is_active);
  const feriados = ligados.filter((feriado) => !!feriado.feriado_nacional).length;
  const diasUteis = countWorkingDays(new Date(ano, 0, 1), new Date(ano, 11, 31), ligados);
  return { feriados, folgas: ligados.length - feriados, diasUteis };
}

/** "14 feriados · 1 folga · 249 dias úteis". */
export function textoDosTotais(totais: TotaisDoAno): string {
  return [
    pluralize(totais.feriados, 'feriado', 'feriados'),
    pluralize(totais.folgas, 'folga', 'folgas'),
    pluralize(totais.diasUteis, 'dia útil', 'dias úteis'),
  ].join(' · ');
}

/** Onde o foco começa: hoje, se o ano é o de hoje; senão, 1º de janeiro. */
export function focoInicial(ano: number, hoje: Date = new Date()): string {
  return hoje.getFullYear() === ano ? isoDoDia(hoje) : `${ano}-01-01`;
}

/** O dia para onde a seta leva, preso ao ano; `null` se a tecla não é de navegação. */
export function diaVizinho(iso: string, tecla: string, ano: number): string | null {
  const passo = PASSO_DA_TECLA[tecla];
  if (passo === undefined) return null;
  const destino = isoDoDia(addDays(parseISO(iso), passo));
  if (destino < `${ano}-01-01`) return `${ano}-01-01`;
  if (destino > `${ano}-12-31`) return `${ano}-12-31`;
  return destino;
}

/**
 * O formulário de criação aberto a partir de um dia: a folga é pontual, naquela data; o feriado da
 * cidade é fixo, no dia e mês, e repete todo ano. O admin pode mudar o tipo no formulário.
 */
export function novoAvulsoNoDia(acao: AcaoDoDia, data: Date): NovoAvulsoNoDia {
  if (acao === AcaoDoDia.CRIAR_FERIADO_DA_CIDADE) {
    return {
      titulo: 'Novo feriado da cidade',
      valores: { name: '', holiday_type: 'fixed', fixed_day: data.getDate(), fixed_month: data.getMonth() + 1 },
    };
  }
  return { titulo: 'Nova folga', valores: { name: '', holiday_type: 'one_time', specific_date: isoDoDia(data) } };
}

/** O selo do dia com feriado, nas ações do dia. */
export const SELO_DO_TIPO: Record<TipoDoDia, string> = {
  [TipoDoDia.NACIONAL]: 'Nacional',
  [TipoDoDia.NACIONAL_TROCADO]: 'Nacional',
  [TipoDoDia.AVULSO]: 'Folga ou feriado da cidade',
  [TipoDoDia.DESLIGADO]: 'Desligado',
  [TipoDoDia.FIM_DE_SEMANA]: 'Fim de semana',
  [TipoDoDia.UTIL]: 'Dia útil',
};

/** Um registro no tooltip: o nome, a data de antes se trocado, e "desligado". */
export function textoDoRegistro(registro: RegistroDoDia): string {
  const partes = [registro.feriado.name];
  if (registro.era) partes.push(`era ${registro.era}`);
  if (registro.tipo === TipoDoDia.DESLIGADO) partes.push('desligado');
  return partes.join(' · ');
}

/** O tooltip do dia: uma linha por feriado ou folga do dia; sem nenhum, vazio (sem tooltip). */
export const linhasDoTooltip = (dia: Pick<DiaDoCalendario, 'registros'>): string[] => dia.registros.map(textoDoRegistro);

/**
 * O subtítulo das ações do dia: sem registro, o tipo do dia; com um, a data (e a de antes, se o
 * nacional foi trocado); com mais de um, nenhum (a data já é o título e cada grupo tem o nome).
 */
export function subtituloDoDia(dia: Pick<DiaDoCalendario, 'data' | 'registros' | 'tipo'>): string | null {
  const [unico, ...outros] = dia.registros;
  if (!unico) return SELO_DO_TIPO[dia.tipo];
  if (outros.length) return null;
  return unico.era ? `${dataCurta(dia.data)} · era ${unico.era}` : dataCurta(dia.data);
}

/** O título das ações do dia: o nome do feriado, se é o único do dia; senão, a data. */
export const tituloDoDia = (dia: Pick<DiaDoCalendario, 'data' | 'registros'>): string =>
  dia.registros.length === 1 ? dia.registros[0].feriado.name : dataCurta(dia.data);

/** Desligar e Ligar resolvem ali mesmo; as outras ações abrem um diálogo, que fica com o foco. */
export const acaoResolveNoLugar = (acao: AcaoDoDia): boolean => acao === AcaoDoDia.DESLIGAR || acao === AcaoDoDia.LIGAR;
