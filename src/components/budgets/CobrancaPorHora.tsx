import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  eCobrancaPorHora, horasDigitadas, nomeDoCargo, pisoAcimaDoTeto, receitaMensalDoPiso, tarifaDoCargo, aoBaterOTetoGravado,
} from '@/lib/budget/cobrancaPorHora';
import { OPCOES_AO_BATER_O_TETO, ROTULO_AO_BATER_O_TETO } from '@/lib/budget/cobrancaPorHora.constants';
import { formatCurrency } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { SENIORITY_OPTIONS } from '@/types/roleRate';
import type { AoBaterOTeto, PropsDaCobrancaPorHora, PropsDaCobrancaPorHoraNoDetalhe, PropsDoCargoDaHora } from '@/types/cobrancaPorHora';

function Linha(props: { rotulo: string; valor: string; forte?: boolean; alerta?: boolean }) {
  const { rotulo, valor, forte = false, alerta = false } = props;
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className={cn('tabular-nums', forte && 'font-semibold', alerta && 'text-destructive')}>{valor}</span>
    </div>
  );
}

const textoDasHoras = (horas: number | null | undefined) => (horas == null ? '' : String(horas));

/** Um cargo: custo da tabela, tarifa negociada, piso e teto de horas por mês. */
function CargoDaHora(props: PropsDoCargoDaHora) {
  const { cargo, onCargo } = props;
  const invalido = pisoAcimaDoTeto(cargo);
  const id = cargo.tempId;
  return (
    <div className="grid gap-3 border-b py-3 last:border-b-0 sm:grid-cols-[1fr_8rem_9rem_6rem_6rem] sm:items-end">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{nomeDoCargo(cargo.roleName, cargo.seniority, SENIORITY_OPTIONS)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">Custo {formatCurrency(cargo.hourlyRate)}/h</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`tarifa-${id}`}>Tarifa/h</Label>
        <CurrencyInput id={`tarifa-${id}`} value={tarifaDoCargo(cargo)} onValueChange={(v) => onCargo({ ...cargo, tarifa: v })} />
      </div>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Receita/mês</span>
        <p className="h-10 py-2 text-sm tabular-nums">{formatCurrency((cargo.pisoHorasMes ?? 0) * tarifaDoCargo(cargo))}</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`piso-${id}`}>Piso (h)</Label>
        <Input id={`piso-${id}`} type="number" min={0} step={1} value={textoDasHoras(cargo.pisoHorasMes)} aria-invalid={invalido}
          onChange={(e) => onCargo({ ...cargo, pisoHorasMes: horasDigitadas(e.target.value) })} className={cn('text-right', invalido && 'border-destructive')} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`teto-${id}`}>Teto (h)</Label>
        <Input id={`teto-${id}`} type="number" min={1} step={1} value={textoDasHoras(cargo.tetoHorasMes)} aria-invalid={invalido}
          onChange={(e) => onCargo({ ...cargo, tetoHorasMes: horasDigitadas(e.target.value) })} className={cn('text-right', invalido && 'border-destructive')} />
      </div>
      {invalido && <p role="alert" className="text-xs text-destructive sm:col-span-5">Piso acima do teto</p>}
    </div>
  );
}

function AoBaterOTetoCampo(props: { valor: AoBaterOTeto | null; onValor: (v: AoBaterOTeto) => void }) {
  const { valor, onValor } = props;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="ao-bater-o-teto">Ao bater o teto</Label>
      <Select value={valor ?? undefined} onValueChange={(v) => onValor(v as AoBaterOTeto)}>
        <SelectTrigger id="ao-bater-o-teto" aria-invalid={valor == null} className={cn(valor == null && 'border-destructive')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPCOES_AO_BATER_O_TETO.map((o) => <SelectItem key={o} value={o}>{ROTULO_AO_BATER_O_TETO[o]}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Passo 3 da cobrança por hora (US-0061): tarifa, piso e teto por cargo, o combinado e a receita do piso. */
export function CobrancaPorHora(props: PropsDaCobrancaPorHora) {
  const { cargos, onCargos, aoBaterOTeto, onAoBaterOTeto, calculo, meses, administrativas, impostos, comissao, comissaoMaxima, onComissao, minimo } = props;
  const trocar = (novo: (typeof cargos)[number]) => onCargos(cargos.map((c) => (c.tempId === novo.tempId ? novo : c)));
  return (
    <div className="space-y-6">
      <div>
        <p className="ui-label mb-1">Cargos</p>
        {cargos.map((c) => <CargoDaHora key={c.tempId} cargo={c} onCargo={trocar} />)}
      </div>
      <AoBaterOTetoCampo valor={aoBaterOTeto} onValor={onAoBaterOTeto} />
      <div className="space-y-1 rounded-lg border p-4">
        <p className="ui-label mb-2">Receita pelo piso</p>
        <Linha rotulo="Receita do piso/mês" valor={formatCurrency(receitaMensalDoPiso(cargos))} />
        <Linha rotulo={`Receita do piso · ${meses} ${meses === 1 ? 'mês' : 'meses'}`} valor={formatCurrency(calculo.finalTotal)} forte />
        <Linha rotulo="Custo total" valor={`- ${formatCurrency(calculo.totalCost)}`} />
        <Linha rotulo={`Impostos (${impostos}%)`} valor={`- ${formatCurrency(calculo.taxes)}`} />
        <Linha rotulo={`Desp. administrativas (${administrativas}%)`} valor={`- ${formatCurrency(calculo.adminExpenses)}`} />
        <div className="flex items-center justify-between gap-2 py-1">
          <Label htmlFor="hora-comissao" className="text-sm font-normal text-muted-foreground">Comissão (máx. {comissaoMaxima}%)</Label>
          <div className="flex items-center gap-2">
            <Input id="hora-comissao" type="number" min={0} max={comissaoMaxima} step={0.1} value={comissao} className="h-8 w-20 text-right"
              onChange={(e) => onComissao(Math.min(Number(e.target.value) || 0, comissaoMaxima))} />
            <span className="w-28 text-right text-sm tabular-nums">- {formatCurrency(calculo.commission)}</span>
          </div>
        </div>
        <Linha rotulo="Margem líquida" valor={formatCurrency(calculo.netMargin)} forte />
        <Linha rotulo={`Margem (mín. ${minimo}%)`} valor={`${calculo.effectiveMarginPercent.toFixed(1)}%`} alerta={calculo.effectiveMarginPercent < minimo} />
      </div>
    </div>
  );
}

/** Na página do orçamento: tarifa, piso e teto de cada cargo e o combinado do teto. */
export function CobrancaPorHoraNoDetalhe(props: PropsDaCobrancaPorHoraNoDetalhe) {
  const { orcamento } = props;
  if (!eCobrancaPorHora(orcamento.billing_type)) return null;
  const aoBater = aoBaterOTetoGravado(orcamento.ao_bater_o_teto);
  return (
    <div className="space-y-1 border-t pt-3">
      <p className="ui-label mb-1">Cobrança por hora</p>
      {(orcamento.roles ?? []).map((r) => (
        <Linha key={r.id} rotulo={nomeDoCargo(r.role_name, r.seniority, SENIORITY_OPTIONS)}
          valor={`${formatCurrency(r.tarifa ?? r.hourly_rate)}/h · piso ${textoDasHoras(r.piso_horas_mes) || '—'} h · teto ${textoDasHoras(r.teto_horas_mes) || '—'} h`} />
      ))}
      <Linha rotulo="Ao bater o teto" valor={aoBater ? ROTULO_AO_BATER_O_TETO[aoBater] : '—'} />
    </div>
  );
}
