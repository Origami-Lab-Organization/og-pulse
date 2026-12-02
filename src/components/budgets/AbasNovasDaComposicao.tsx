import { ComissoesPagas } from '@/components/budgets/ComissoesPagas';
import { ViagemEOutros } from '@/components/budgets/ViagemEOutros';
import { ABA_COMISSOES, ABA_VIAGEM_E_OUTROS, CATEGORIAS_DE_VIAGEM_E_OUTROS, GRADE_DAS_COLUNAS } from '@/lib/budget/custosDoOrcamento.constants';
import { custosDaCategoria, totalDaCategoria, trocarCustos } from '@/lib/budget/custosDoOrcamento';
import { formatCurrency } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { PropsDasAbasNovasDaComposicao, PropsDasColunasDosCustos, PropsDosNovosCustosNoResumo } from '@/types/custosDoOrcamento';

/** As abas que a US-0063 acrescenta à composição: viagem e outros, e comissões pagas. */
export function AbasNovasDaComposicao(props: PropsDasAbasNovasDaComposicao) {
  const { aba, materiais, onMateriais, comissoes, onComissoes, receita, maximo } = props;
  if (aba === ABA_VIAGEM_E_OUTROS) {
    return (
      <ViagemEOutros
        custos={custosDaCategoria(materiais, CATEGORIAS_DE_VIAGEM_E_OUTROS)}
        onCustos={(novos) => onMateriais(trocarCustos(materiais, novos, CATEGORIAS_DE_VIAGEM_E_OUTROS))}
      />
    );
  }
  if (aba === ABA_COMISSOES) return <ComissoesPagas comissoes={comissoes} onComissoes={onComissoes} receita={receita} maximo={maximo} />;
  return null;
}

function Linha(props: { rotulo: string; valor: number }) {
  const { rotulo, valor } = props;
  if (valor <= 0) return null;
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span>{formatCurrency(valor)}</span>
    </div>
  );
}

/** No resumo de custos: viagem e outros, e as comissões em valor (que entram no custo total). */
export function NovosCustosNoResumo(props: PropsDosNovosCustosNoResumo) {
  const { materiais, comissoesEmValor } = props;
  return (
    <>
      <Linha rotulo="Viagem e outros" valor={totalDaCategoria(materiais, CATEGORIAS_DE_VIAGEM_E_OUTROS)} />
      <Linha rotulo="Comissões pagas" valor={comissoesEmValor} />
    </>
  );
}

/**
 * "Custos totais" da precificação: as colunas somam o custo total. Viagem e outros, e as comissões em
 * valor, aparecem quando existem (antes ficavam no total sem coluna).
 */
export function ColunasDosCustos(props: PropsDasColunasDosCustos) {
  const { maoDeObra, fornecedores, totalDosMateriais, materiais, comissoesEmValor } = props;
  const viagem = totalDaCategoria(materiais, CATEGORIAS_DE_VIAGEM_E_OUTROS);
  const colunas = [
    { rotulo: 'Mão de Obra', valor: maoDeObra, fixa: true },
    { rotulo: 'Fornecedores', valor: fornecedores, fixa: true },
    { rotulo: 'Materiais', valor: totalDosMateriais - viagem, fixa: true },
    { rotulo: 'Viagem e outros', valor: viagem, fixa: false },
    { rotulo: 'Comissões pagas', valor: comissoesEmValor, fixa: false },
  ].filter((c) => c.fixa || c.valor > 0);
  return (
    <div className={cn('grid gap-4 text-center', GRADE_DAS_COLUNAS[colunas.length])}>
      {colunas.map((c) => (
        <div key={c.rotulo}>
          <span className="text-xs text-muted-foreground">{c.rotulo}</span>
          <p className="text-base font-semibold mt-1">{formatCurrency(c.valor)}</p>
        </div>
      ))}
    </div>
  );
}
