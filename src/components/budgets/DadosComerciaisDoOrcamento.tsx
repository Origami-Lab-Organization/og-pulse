import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useServiceRevenueModels } from '@/hooks/useServiceRevenueModels';
import { useServices } from '@/hooks/useServices';
import { dataDaqui } from '@/lib/budget/estadoDoOrcamento';
import type { PropsDosDadosComerciais } from '@/types/estadoDoOrcamento';

/** Serviço e modelo de receita do catálogo (só os ativos); trocar o serviço traz a chance padrão dele. */
function ServicoEModelo({ dados, mudar }: PropsDosDadosComerciais) {
  const { data: servicos = [] } = useServices();
  const { data: modelos = [] } = useServiceRevenueModels();
  const ativos = servicos.filter((s) => s.isActive || s.id === dados.serviceId);
  const doServico = modelos.filter((m) => m.serviceId === dados.serviceId && (m.isActive || m.id === dados.revenueModelId));
  const escolherServico = (id: string) => {
    const chance = servicos.find((s) => s.id === id)?.chancePadraoPercent;
    mudar({ serviceId: id, revenueModelId: '', chancePercent: chance == null ? dados.chancePercent : String(chance) });
  };
  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-servico">Serviço</Label>
        <Select value={dados.serviceId} onValueChange={escolherServico}>
          <SelectTrigger id="orcamento-servico"><SelectValue /></SelectTrigger>
          <SelectContent>{ativos.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-modelo">Modelo de receita</Label>
        <Select value={dados.revenueModelId} onValueChange={(id) => mudar({ revenueModelId: id })} disabled={!dados.serviceId}>
          <SelectTrigger id="orcamento-modelo"><SelectValue /></SelectTrigger>
          <SelectContent>{doServico.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </>
  );
}

/**
 * Dados comerciais do orçamento (US-0058): serviço e modelo de receita do catálogo, a chance da
 * receita ponderada e a validade. Sem validade, vale a padrão do tenant ao enviar.
 */
export function DadosComerciaisDoOrcamento(props: PropsDosDadosComerciais & { oculto?: boolean }) {
  const { dados, mudar, oculto = false } = props;
  if (oculto) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ServicoEModelo dados={dados} mudar={mudar} />
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-chance">Chance (%)</Label>
        <Input id="orcamento-chance" inputMode="decimal" value={dados.chancePercent} onChange={(e) => mudar({ chancePercent: e.target.value })} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-validade">Validade</Label>
        <Input id="orcamento-validade" type="date" min={dataDaqui(0)} value={dados.validUntil} onChange={(e) => mudar({ validUntil: e.target.value })} />
      </div>
    </div>
  );
}
