import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ESCOPO_FIXO, textoDasParcelas } from '@/lib/budget/parcelas';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { BILLING_TYPE_LABELS, type BillingType } from '@/types/service';
import type { ProspectBudgetLite } from '@/types/prospectDeal';
import type { PropsDaEscolhaDoGanho, PropsDaLinhaDasCondicoes, PropsDasCondicoesDoOrcamento } from '@/types/proposta';

const nomeDo = (o: ProspectBudgetLite) => `#${o.budget_number} · v${o.versao ?? 1} · ${o.title}`;

/** Com mais de um Enviado, a pessoa diz qual o cliente aceitou (US-0092, 03/12/2026). */
function QualFoiAceito(props: PropsDaEscolhaDoGanho) {
  const { opcoes, escolhido, onEscolher } = props;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Orçamento aceito</legend>
      <RadioGroup value={escolhido ?? ''} onValueChange={onEscolher}>
        {opcoes.map((o) => (
          <div key={o.id} className="flex items-center gap-2">
            <RadioGroupItem id={`ganho-orcamento-${o.id}`} value={o.id} />
            <Label htmlFor={`ganho-orcamento-${o.id}`} className="flex min-w-0 flex-1 justify-between gap-2 font-normal">
              <span className="truncate">{nomeDo(o)}</span>
              <span className="shrink-0 tabular-nums">{formatCurrency(Number(o.final_total))}</span>
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

function Linha(props: PropsDaLinhaDasCondicoes) {
  const { termo, valor } = props;
  if (!valor) return null;
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{termo}</dt>
      <dd className="text-right tabular-nums">{valor}</dd>
    </div>
  );
}

const formaDo = (o: ProspectBudgetLite) => (o.billing_type ? BILLING_TYPE_LABELS[o.billing_type as BillingType] ?? null : null);
const parcelasDo = (o: ProspectBudgetLite) =>
  o.billing_type === ESCOPO_FIXO && o.parcelas ? textoDasParcelas(Number(o.final_total), o.parcelas, formatCurrency) : null;
const duracaoDo = (o: ProspectBudgetLite) =>
  o.duration_months ? `${o.duration_months} ${o.duration_months === 1 ? 'mês' : 'meses'}` : null;

/** As condições e os valores do orçamento que o Ganho aceita, para a pessoa conferir. */
function CondicoesDoOrcamento(props: PropsDasCondicoesDoOrcamento) {
  const { orcamento } = props;
  return (
    <dl aria-label="Condições do orçamento" className="space-y-1.5 rounded-lg border p-3 text-sm">
      <Linha termo="Orçamento" valor={nomeDo(orcamento)} />
      <Linha termo="Valor final" valor={formatCurrency(Number(orcamento.final_total))} />
      <Linha termo="Forma" valor={formaDo(orcamento)} />
      <Linha termo="Parcelas" valor={parcelasDo(orcamento)} />
      <Linha termo="Duração" valor={duracaoDo(orcamento)} />
      <Linha termo="Válido até" valor={orcamento.valid_until ? formatDate(orcamento.valid_until) : null} />
    </dl>
  );
}

/**
 * O orçamento do Ganho novo: com mais de um Enviado, a escolha de qual foi aceito; escolhido (ou
 * com um só), as condições e os valores dele, que a pessoa confere antes de registrar.
 */
export function EscolhaDoGanho(props: PropsDaEscolhaDoGanho) {
  const { opcoes, escolhido } = props;
  const orcamento = opcoes.find((o) => o.id === escolhido) ?? null;
  return (
    <div className="space-y-3">
      {opcoes.length > 1 && <QualFoiAceito {...props} />}
      {orcamento && <CondicoesDoOrcamento orcamento={orcamento} />}
    </div>
  );
}
