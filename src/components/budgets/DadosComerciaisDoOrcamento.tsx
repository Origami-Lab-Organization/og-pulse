import { useCallback, useEffect, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useServiceRevenueModels } from '@/hooks/useServiceRevenueModels';
import { useServiceLines } from '@/hooks/useServiceLines';
import { useServices } from '@/hooks/useServices';
import { dataDaqui } from '@/lib/budget/estadoDoOrcamento';
import { modelosOrcaveis } from '@/lib/budget/modeloDoOrcamento';
import type { PropsDosDadosComerciais } from '@/types/estadoDoOrcamento';
import type { Service } from '@/types/service';

/** A linha do serviço salvo, quando o orçamento é aberto para editar e a linha ainda não veio. */
function useLinhaDoServicoSalvo({ dados, mudar }: PropsDosDadosComerciais, servicos: Service[]) {
  const linhaSalva = servicos.find((s) => s.id === dados.serviceId)?.serviceLineId ?? '';
  useEffect(() => {
    if (!dados.linhaId && linhaSalva) mudar({ linhaId: linhaSalva });
  }, [dados.linhaId, linhaSalva, mudar]);
}

/**
 * Orçamento novo de Oportunidade (US-0091): já vem com o serviço dela (e o modelo, quando é um só).
 * Espera os modelos carregarem, senão o modelo único não seria escolhido.
 */
function useServicoDaOportunidade(props: PropsDosDadosComerciais, temModelos: boolean, escolher: (id: string) => void) {
  const { dados, servicoDaOportunidade } = props;
  useEffect(() => {
    if (servicoDaOportunidade && !dados.serviceId && temModelos) escolher(servicoDaOportunidade);
  }, [servicoDaOportunidade, dados.serviceId, temModelos, escolher]);
}

function Campo(props: { id: string; rotulo: string; children: ReactNode }) {
  const { id, rotulo, children } = props;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}

/**
 * Linha de serviço, serviço e modelo de receita do catálogo, cada um no seu campo (30/11/2026): a
 * linha filtra os serviços, para o mesmo serviço de duas linhas não aparecer duplicado. Só os ativos.
 */
function LinhaServicoEModelo(props: PropsDosDadosComerciais) {
  const { dados, mudar, servicoTravado = false } = props;
  const { data: linhas = [] } = useServiceLines();
  const { data: servicos = [] } = useServices();
  const { data: modelos = [] } = useServiceRevenueModels();
  useLinhaDoServicoSalvo(props, servicos);
  // Só serviço com algum modelo que já dá para orçar; só linha com algum desses serviços.
  const orcavel = (s: Service) => (s.isActive || s.id === dados.serviceId) && modelosOrcaveis(modelos, s.id, dados.revenueModelId).length > 0;
  const comServico = new Set(servicos.filter(orcavel).map((s) => s.serviceLineId));
  const linhasAtivas = linhas.filter((l) => (l.isActive && comServico.has(l.id)) || l.id === dados.linhaId);
  const daLinha = servicos.filter((s) => s.serviceLineId === dados.linhaId && orcavel(s));
  const doServico = modelosOrcaveis(modelos, dados.serviceId, dados.revenueModelId);
  // Com um modelo só, ele já vem escolhido (30/11/2026).
  const escolherServico = useCallback((id: string) => {
    const unicos = modelosOrcaveis(modelos, id);
    mudar({ serviceId: id, revenueModelId: unicos.length === 1 ? unicos[0].id : '' });
  }, [modelos, mudar]);
  useServicoDaOportunidade(props, modelos.length > 0, escolherServico);
  return (
    <>
      <Campo id="orcamento-linha" rotulo="Linha de serviço">
        <Select value={dados.linhaId} onValueChange={(id) => mudar({ linhaId: id, serviceId: '', revenueModelId: '' })} disabled={servicoTravado}>
          <SelectTrigger id="orcamento-linha"><SelectValue /></SelectTrigger>
          <SelectContent>{linhasAtivas.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
        </Select>
      </Campo>
      <Campo id="orcamento-servico" rotulo="Serviço">
        <Select value={dados.serviceId} onValueChange={escolherServico} disabled={servicoTravado || !dados.linhaId}>
          <SelectTrigger id="orcamento-servico"><SelectValue /></SelectTrigger>
          <SelectContent>{daLinha.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
      </Campo>
      <Campo id="orcamento-modelo" rotulo="Modelo de receita">
        <Select value={dados.revenueModelId} onValueChange={(id) => mudar({ revenueModelId: id })} disabled={!dados.serviceId}>
          <SelectTrigger id="orcamento-modelo"><SelectValue /></SelectTrigger>
          <SelectContent>{doServico.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
        </Select>
      </Campo>
    </>
  );
}

/**
 * Dados comerciais do orçamento (US-0058): linha, serviço e modelo de receita do catálogo e a
 * validade. Sem validade, vale a padrão do tenant ao enviar. A chance não fica no orçamento (30/11/2026).
 */
export function DadosComerciaisDoOrcamento(props: PropsDosDadosComerciais & { oculto?: boolean }) {
  const { oculto = false, ...comerciais } = props;
  if (oculto) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <LinhaServicoEModelo {...comerciais} />
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-validade">Validade</Label>
        <Input id="orcamento-validade" type="date" min={dataDaqui(0)} value={comerciais.dados.validUntil} onChange={(e) => comerciais.mudar({ validUntil: e.target.value })} />
      </div>
    </div>
  );
}
