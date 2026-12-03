/** Custos do orçamento revistos (US-0063). */
import type { BeneficiarioDaComissao, CategoriaDoCusto, FormaDaComissao } from '@/types/custosDoOrcamento';

export const CATEGORIA_DO_CUSTO = { MATERIAL: 'material', VIAGEM: 'viagem', OUTROS: 'outros' } as const;

/** Viagem e "Outros", na aba própria da composição; materiais ficam na aba deles. */
export const CATEGORIAS_DE_VIAGEM_E_OUTROS: readonly CategoriaDoCusto[] = ['viagem', 'outros'];
export const CATEGORIAS_DE_MATERIAIS: readonly CategoriaDoCusto[] = ['material'];

export const ROTULO_DA_CATEGORIA: Readonly<Record<CategoriaDoCusto, string>> = {
  material: 'Material',
  viagem: 'Viagem',
  outros: 'Outros',
};

export const ROTULO_DO_BENEFICIARIO: Readonly<Record<BeneficiarioDaComissao, string>> = {
  parceiro: 'Parceiro que indicou',
  pessoa: 'Quem vendeu',
};

export const ROTULO_DA_FORMA: Readonly<Record<FormaDaComissao, string>> = {
  percentual: '% da receita',
  valor: 'Valor',
};

/** As abas novas da composição de custos. */
export const ABA_VIAGEM_E_OUTROS = 'outros';
export const ABA_COMISSOES = 'comissoes';

/** Formulários sem comissão paga nem viagem: sem receita, ou só receita (indicação). */
export const FORMULARIOS_SEM_COMISSAO_PAGA: readonly string[] = ['no_revenue', 'indication'];

/** Formulários cuja composição é só a equipe (e as comissões): a cobrança por hora (US-0076). */
export const FORMULARIOS_SO_COM_EQUIPE: readonly string[] = ['hourly'];

/** Colunas do bloco "Custos totais" da precificação, conforme quantos custos aparecem. */
export const GRADE_DAS_COLUNAS: Readonly<Record<number, string>> = { 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' };
