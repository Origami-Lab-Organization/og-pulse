import type { BudgetCalculation, BudgetMaterialInput, CreateBudgetInput } from '@/types/budget';
import type { CategoriaDoCusto, ComissaoPaga, ComissaoPagaDB, EntradaDoMaximoDeComissao } from '@/types/custosDoOrcamento';
import { CATEGORIA_DO_CUSTO, FORMULARIOS_SEM_COMISSAO_PAGA, FORMULARIOS_SO_COM_EQUIPE, ROTULO_DA_CATEGORIA } from './custosDoOrcamento.constants';

/**
 * Custos do orçamento revistos (US-0063). Viagem e "Outros" são custos pontuais, como os materiais, e
 * entram no markup do mesmo jeito. Comissões pagas: as em percentual somam o percentual de comissão do
 * markup; as em valor são custo (o preço que cobre um custo fixo V com os percentuais p é
 * (custo + V) / (1 - p), exatamente o markup com V no custo).
 */

export const categoriaDoCusto = (m: Pick<BudgetMaterialInput, 'categoria'>): CategoriaDoCusto => m.categoria ?? CATEGORIA_DO_CUSTO.MATERIAL;

export const custosDaCategoria = (todos: readonly BudgetMaterialInput[], categorias: readonly CategoriaDoCusto[]) =>
  todos.filter((m) => categorias.includes(categoriaDoCusto(m)));

/** Troca os custos de umas categorias, mantendo os das outras. */
export const trocarCustos = (todos: readonly BudgetMaterialInput[], novos: BudgetMaterialInput[], categorias: readonly CategoriaDoCusto[]) =>
  [...todos.filter((m) => !categorias.includes(categoriaDoCusto(m))), ...novos];

export const totalDaCategoria = (todos: readonly BudgetMaterialInput[], categorias: readonly CategoriaDoCusto[]) =>
  custosDaCategoria(todos, categorias).reduce((soma, m) => soma + (m.value || 0), 0);

export const somaDosPercentuais = (lista: readonly ComissaoPaga[]) =>
  lista.reduce((soma, c) => soma + (c.forma === 'percentual' ? c.percentual : 0), 0);

export const somaDosValores = (lista: readonly ComissaoPaga[]) =>
  lista.reduce((soma, c) => soma + (c.forma === 'valor' ? c.valor : 0), 0);

/** O valor de uma comissão: o informado, ou o percentual sobre a receita. */
export const valorDaComissao = (c: ComissaoPaga, receita: number) => (c.forma === 'valor' ? c.valor : receita * (c.percentual / 100));

/**
 * O que as comissões somam ao custo: as em valor e, no percentual (que não tem markup), também as em
 * percentual sobre a receita cheia.
 */
export function custoDasComissoes(formulario: string, lista: readonly ComissaoPaga[], receitaCheia: number): number {
  if (FORMULARIOS_SEM_COMISSAO_PAGA.includes(formulario)) return 0;
  const doPercentual = formulario === 'success_fee' ? receitaCheia * (somaDosPercentuais(lista) / 100) : 0;
  return somaDosValores(lista) + doPercentual;
}

const ID_DAS_COMISSOES = 'comissoes-pagas';

/** Os materiais do cálculo: os do orçamento e, se houver, o custo das comissões. Nunca são gravados assim. */
export const materiaisDoCalculo = (materiais: readonly BudgetMaterialInput[] | undefined, custo: number): BudgetMaterialInput[] =>
  custo > 0 ? [...(materiais ?? []), { tempId: ID_DAS_COMISSOES, description: 'Comissões pagas', value: custo }] : [...(materiais ?? [])];

/** Dos materiais do cálculo, só o custo das comissões pagas (a cobrança por hora não tem materiais, US-0076). */
export const soAsComissoes = (materiais: readonly BudgetMaterialInput[]): BudgetMaterialInput[] =>
  materiais.filter((m) => m.tempId === ID_DAS_COMISSOES);

/** Tira o custo das comissões da linha de materiais (ele continua no custo total). */
export const separarComissoes = <T extends BudgetCalculation>(calculo: T, custo: number): T => ({ ...calculo, materialsTotal: calculo.materialsTotal - custo });

/** As comissões passam do máximo: percentuais + valores convertidos sobre a receita. */
export function comissaoAcimaDoMaximo(e: EntradaDoMaximoDeComissao): boolean {
  const convertido = e.receita > 0 ? (e.valores / e.receita) * 100 : 0;
  return e.percentual + convertido > e.maximo;
}

/** Pede a aprovação do admin: margem abaixo do mínimo ou comissões acima do máximo. */
export const precisaDeAprovacao = (margem: number | null, minimo: number, comissaoAcima: boolean): boolean =>
  (margem != null && margem < minimo) || comissaoAcima;

/** A receita cheia do percentual ao gravar: benefício × percentual. */
const receitaCheiaAoGravar = (input: CreateBudgetInput) => (input.expectedRevenue12m ?? 0) * ((input.successFeePercent ?? 0) / 100);

/** Os materiais do cálculo ao gravar, com o custo das comissões. */
export const materiaisAoGravar = (input: CreateBudgetInput): BudgetMaterialInput[] =>
  materiaisDoCalculo(input.materials, custoDasComissoes(input.billingType ?? '', input.comissoes ?? [], receitaCheiaAoGravar(input)));

/** Uma comissão incompleta: sem beneficiário ou sem valor. */
export const comissaoIncompleta = (c: ComissaoPaga): boolean =>
  !(c.empresaId || c.employeeId) || (c.forma === 'valor' ? c.valor : c.percentual) <= 0;

export const NOVA_COMISSAO = (): ComissaoPaga => ({
  tempId: crypto.randomUUID(), beneficiario: 'pessoa', empresaId: null, employeeId: null, forma: 'percentual', percentual: 0, valor: 0,
});

export const comissaoGravada = (r: ComissaoPagaDB): ComissaoPaga => ({
  tempId: r.id,
  beneficiario: r.beneficiario,
  empresaId: r.empresa_id,
  employeeId: r.employee_id,
  forma: r.forma,
  percentual: Number(r.percentual ?? 0),
  valor: Number(r.valor ?? 0),
});

/** A linha a gravar: só o beneficiário e o número da forma escolhida. */
export const linhaDaComissao = (budgetId: string, c: ComissaoPaga) => ({
  budget_id: budgetId,
  beneficiario: c.beneficiario,
  empresa_id: c.beneficiario === 'parceiro' ? c.empresaId : null,
  employee_id: c.beneficiario === 'pessoa' ? c.employeeId : null,
  forma: c.forma,
  percentual: c.forma === 'percentual' ? c.percentual : null,
  valor: c.forma === 'valor' ? c.valor : null,
});

/**
 * As abas da composição; viagem e outros e comissões só onde há receita com custos. Na cobrança por
 * hora, só a equipe e as comissões: fornecedores e materiais entram na execução do projeto (US-0076).
 */
export function abasDaComposicao(formulario: string, n: { cargos: number; fornecedores: number; materiais: readonly BudgetMaterialInput[]; comissoes: number }) {
  if (FORMULARIOS_SO_COM_EQUIPE.includes(formulario)) {
    return [
      { key: 'roles' as const, label: 'Mão de Obra', count: n.cargos },
      { key: 'comissoes' as const, label: 'Comissões', count: n.comissoes },
    ];
  }
  const base = [
    { key: 'roles' as const, label: 'Mão de Obra', count: n.cargos },
    { key: 'suppliers' as const, label: 'Fornecedores', count: n.fornecedores },
    { key: 'materials' as const, label: 'Materiais', count: custosDaCategoria(n.materiais, ['material']).length },
  ];
  if (FORMULARIOS_SEM_COMISSAO_PAGA.includes(formulario)) return base;
  return [
    ...base,
    { key: 'outros' as const, label: 'Viagem e outros', count: custosDaCategoria(n.materiais, ['viagem', 'outros']).length },
    { key: 'comissoes' as const, label: 'Comissões', count: n.comissoes },
  ];
}

export type AbaDaComposicao = ReturnType<typeof abasDaComposicao>[number]['key'];

/** A descrição do custo gravado, com a categoria quando não é material ("Viagem · Visita ao cliente"). */
export const descricaoDoCusto = (m: { description: string; categoria?: CategoriaDoCusto }): string =>
  categoriaDoCusto(m) === CATEGORIA_DO_CUSTO.MATERIAL ? m.description : `${ROTULO_DA_CATEGORIA[categoriaDoCusto(m)]} · ${m.description}`;
