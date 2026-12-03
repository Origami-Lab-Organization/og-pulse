import type { ReactNode } from 'react';
import { FileText, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { useProspectBudget } from '@/hooks/useProspectDeal';
import { useRotuloDoServico } from '@/hooks/useServicoDaOportunidade';
import { formatCurrency } from '@/lib/formatters';
import { getChannelLabel, INTERACTION_CHANNELS } from '@/lib/interactionChannels';
import { formatarData } from '@/lib/prospecting/prazos';
import { servicoTravadoPeloOrcamento } from '@/lib/prospecting/servicoDaOportunidade';
import { prospectValueSource, resolveProspectValue, type ProspectValueSource } from '@/lib/prospecting/value';
import { getLeverLabel, PROSPECT_LEVERS, type ProspectWithCompany } from '@/types/prospect';
import type { ProspectBudgetLite } from '@/types/prospectDeal';
import { OrcamentosDaOportunidade } from './OrcamentosDaOportunidade';
import { BotaoEditar, CartaoDaFicha, LinhaDeDado } from './FichaDaOportunidade';
import { SeletorDeServico } from './servico/SeletorDeServico';

interface ProspectDealCardProps {
  prospect: ProspectWithCompany;
  /** Nome de quem conduz, já resolvido no diretório. */
  responsavel: string | null;
  diretorio: Array<{ id: string; nome: string }>;
  editando: boolean;
  rascunho: Record<string, string>;
  definir: (campo: string) => (valor: string) => void;
  podeEditar: boolean;
  onEditar: () => void;
  /** Salvar e cancelar da edição, dentro da própria seção. */
  rodape?: ReactNode;
}

/**
 * O negócio da oportunidade (29/09/2026): valor, quem conduz e por onde, observações e o
 * orçamento. Desde 27/10/2026 absorve o antigo cartão "Condução" — os dois editavam e salvavam
 * juntos — e o projeto do Ganho subiu para a faixa do desfecho, no topo da ficha.
 *
 * O valor segue a regra única (`resolveProspectValue`, ADR-0017) e diz de onde veio — quem lê
 * "R$ 48 mil" precisa saber se é o vendido, o orçado ou um palpite.
 */
export function ProspectDealCard(props: ProspectDealCardProps) {
  const { prospect, responsavel, editando, podeEditar, onEditar, rodape } = props;
  const { data: orcamento } = useProspectBudget(prospect.id);
  const comOrcamento = { ...prospect, budget: orcamento ?? null };
  const valor = resolveProspectValue(comOrcamento);
  const resumo = valor > 0 ? `${formatCurrency(valor)} ${STATUS_DO_VALOR[prospectValueSource(comOrcamento)]}` : responsavel;
  return (
    <CartaoDaFicha titulo="Negócio" resumo={resumo} acao={podeEditar && !editando && <BotaoEditar onClick={onEditar} />}>
      <div className="space-y-3">
        {editando ? <EdicaoDoNegocio {...props} /> : <LeituraDoNegocio {...props} />}
        {editando && rodape}
        <OrcamentosDaOportunidade prospect={prospect} />
      </div>
    </CartaoDaFicha>
  );
}

function EdicaoDoNegocio({ prospect, rascunho, definir, diretorio }: ProspectDealCardProps) {
  // O serviço não troca depois que um orçamento saiu com ele (US-0091); o banco também recusa.
  const { data: orcamentos = [] } = useOrcamentosDaOportunidade(prospect.id);
  return (
    <div className="space-y-3">
      <SeletorDeServico
        id="negocio-servico"
        rotulo="Serviço"
        valor={rascunho.service_id ?? ''}
        onChange={definir('service_id')}
        desativado={servicoTravadoPeloOrcamento(orcamentos)}
      />
      <div className="space-y-1">
        <Label htmlFor="negocio-valor" className="text-xs text-muted-foreground">Valor estimado</Label>
        <CurrencyInput
          id="negocio-valor"
          value={Number(rascunho.estimated_value || 0)}
          onValueChange={(v) => definir('estimated_value')(String(v))}
          showPrefix
        />
      </div>
      <CampoDeEscolha
        rotulo="Responsável"
        valor={rascunho.owner_id}
        onChange={definir('owner_id')}
        opcoes={diretorio.map((p) => ({ value: p.id, label: p.nome }))}
      />
      <CampoDeEscolha rotulo="Alavanca / origem" valor={rascunho.lever} onChange={definir('lever')} opcoes={PROSPECT_LEVERS} />
      <CampoDeEscolha
        rotulo="Canal principal"
        valor={rascunho.primary_channel}
        onChange={definir('primary_channel')}
        opcoes={INTERACTION_CHANNELS}
      />
      <div className="space-y-1">
        <Label htmlFor="negocio-notas" className="text-xs text-muted-foreground">Observações</Label>
        <Textarea
          id="negocio-notas"
          rows={4}
          maxLength={10000}
          value={rascunho.notes ?? ''}
          onChange={(e) => definir('notes')(e.target.value)}
        />
      </div>
    </div>
  );
}

const STATUS_DO_VALOR: Record<ProspectValueSource, string> = {
  vendido: 'vendido',
  orcamento: 'orçado',
  estimado: 'estimado',
};

function LeituraDoNegocio({ prospect, responsavel }: ProspectDealCardProps) {
  const { data: orcamento } = useProspectBudget(prospect.id);
  const servico = useRotuloDoServico(prospect.service_id);
  const comOrcamento = { ...prospect, budget: orcamento ?? null };
  const valor = resolveProspectValue(comOrcamento);
  return (
    <div className="space-y-3">
      <dl className="space-y-3.5">
        <LinhaDeDado termo="Valor">
          {valor > 0 && (
            <>
              {formatCurrency(valor)}
              <span className="font-normal text-muted-foreground"> {STATUS_DO_VALOR[prospectValueSource(comOrcamento)]}</span>
            </>
          )}
        </LinhaDeDado>
        <LinhaDeDado termo="Serviço">{servico}</LinhaDeDado>
        <LinhaDeDado termo="Responsável">{responsavel}</LinhaDeDado>
        <LinhaDeDado termo="Alavanca">{getLeverLabel(prospect.lever)}</LinhaDeDado>
        <LinhaDeDado termo="Canal principal">{getChannelLabel(prospect.primary_channel)}</LinhaDeDado>
        <LinhaDeDado termo="1º toque">{prospect.first_touch_at ? formatarData(prospect.first_touch_at) : null}</LinhaDeDado>
      </dl>
      {prospect.notes && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Observações</p>
          <p className="whitespace-pre-line break-words text-sm">{prospect.notes}</p>
        </div>
      )}
    </div>
  );
}

interface CampoDeEscolhaProps {
  rotulo: string;
  valor?: string;
  onChange: (valor: string) => void;
  opcoes: ReadonlyArray<{ value: string; label: string }>;
}

function CampoDeEscolha(props: CampoDeEscolhaProps) {
  const { rotulo, valor, onChange, opcoes } = props;
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{rotulo}</Label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger aria-label={rotulo}><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>
          {opcoes.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
