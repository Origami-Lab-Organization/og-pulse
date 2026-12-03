import { useState } from 'react';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ProspectCompanySelect } from '@/components/prospeccao/ProspectCompanySelect';
import { useToast } from '@/hooks/use-toast';
import { useCadastrarEmpresaAtendida, useEmpresaDoPulse, useNomesDaIndicacao } from '@/hooks/useComissaoPorIndicacao';
import { eComissaoPorIndicacao, indicacaoGravada, receitaDaIndicacao } from '@/lib/budget/comissaoPorIndicacao';
import { formatCurrency } from '@/lib/formatters';
import type { CompanyPrefill } from '@/types/cnpjLookup';
import type { PropsDaComissaoPorIndicacao, PropsDaIndicacaoNoDetalhe } from '@/types/comissaoPorIndicacao';
import type { ProspectCompanyDB } from '@/types/prospect';

function Linha(props: { rotulo: string; valor: string; forte?: boolean }) {
  const { rotulo, valor, forte = false } = props;
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className={forte ? 'font-semibold tabular-nums' : 'tabular-nums'}>{valor}</span>
    </div>
  );
}

const percentualDigitado = (texto: string) => Math.min(100, Math.max(0, Number(texto) || 0));

/** A empresa atendida: uma do Pulse, ou uma nova pelo CNPJ (consulta a Receita e nasce no Pulse). */
function EmpresaAtendida(props: { id: string | null; onId: (id: string | null) => void }) {
  const { id, onId } = props;
  const { toast } = useToast();
  const { data: salva } = useEmpresaDoPulse(id);
  const [escolhida, setEscolhida] = useState<ProspectCompanyDB | null>(null);
  const cadastrar = useCadastrarEmpresaAtendida();
  const valor = escolhida?.id === id ? escolhida : (salva ?? null);
  const escolher = (empresa: ProspectCompanyDB | null) => { setEscolhida(empresa); onId(empresa?.id ?? null); };
  const nova = (prefill: CompanyPrefill) =>
    cadastrar.mutate(prefill, {
      onSuccess: escolher,
      onError: (e: Error) => toast({ title: 'Erro ao cadastrar a empresa', description: e.message, variant: 'destructive' }),
    });
  return (
    <div className="grid gap-1.5">
      <Label>Empresa atendida</Label>
      <ProspectCompanySelect value={valor} onChange={escolher} onCreateNew={nova} disabled={cadastrar.isPending} />
    </div>
  );
}

/**
 * Comissão por indicação (US-0062): a Origami recebe um percentual do que o parceiro cobra sobre o
 * pleito. A Oportunidade e o orçamento são do parceiro, que paga; a atendida é escolhida aqui.
 */
export function ComissaoPorIndicacao(props: PropsDaComissaoPorIndicacao) {
  const { dados, onDados, oportunidadeId } = props;
  const { pagadora } = useNomesDaIndicacao(null, oportunidadeId);
  const mudar = (parte: Partial<typeof dados>) => onDados({ ...dados, ...parte });
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <EmpresaAtendida id={dados.empresaAtendidaId} onId={(empresaAtendidaId) => mudar({ empresaAtendidaId })} />
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Quem paga</span>
          <p className="flex h-9 items-center truncate text-sm">{pagadora}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="indicacao-pleito">Valor do pleito</Label>
          <CurrencyInput id="indicacao-pleito" value={dados.valorDoPleito} onValueChange={(valorDoPleito) => mudar({ valorDoPleito })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="indicacao-parceiro">Percentual do parceiro (%)</Label>
          <Input id="indicacao-parceiro" type="number" min={0} max={100} step={0.1} value={dados.percentualDoParceiro}
            onChange={(e) => mudar({ percentualDoParceiro: percentualDigitado(e.target.value) })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="indicacao-origami">Percentual da Origami (%)</Label>
          <Input id="indicacao-origami" type="number" min={0} max={100} step={0.1} value={dados.percentualDaOrigami}
            onChange={(e) => mudar({ percentualDaOrigami: percentualDigitado(e.target.value) })} />
        </div>
      </div>
      <div className="rounded-lg border p-4">
        <Linha rotulo="Parceiro recebe" valor={formatCurrency(dados.valorDoPleito * (dados.percentualDoParceiro / 100))} />
        <Linha rotulo="Receita da Origami" valor={formatCurrency(receitaDaIndicacao(dados))} forte />
      </div>
    </div>
  );
}

/** Na página do orçamento: atendida, quem paga, pleito, percentuais e a receita. */
export function IndicacaoNoDetalhe(props: PropsDaIndicacaoNoDetalhe) {
  const { orcamento } = props;
  const dados = indicacaoGravada(orcamento);
  const nomes = useNomesDaIndicacao(dados.empresaAtendidaId, orcamento.prospect_id ?? null);
  if (!eComissaoPorIndicacao(orcamento.billing_type)) return null;
  return (
    <div className="space-y-1 border-t pt-3">
      <p className="ui-label mb-1">Comissão por indicação</p>
      <Linha rotulo="Empresa atendida" valor={nomes.atendida} />
      <Linha rotulo="Quem paga" valor={nomes.pagadora} />
      <Linha rotulo="Valor do pleito" valor={formatCurrency(dados.valorDoPleito)} />
      <Linha rotulo="Percentuais" valor={`${dados.percentualDoParceiro}% do parceiro · ${dados.percentualDaOrigami}% da Origami`} />
      <Linha rotulo="Receita da Origami" valor={formatCurrency(receitaDaIndicacao(dados))} forte />
    </div>
  );
}
