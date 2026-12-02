import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  eCobrancaPorHora, horasDigitadas, nomeDoCargo, pisoAcimaDoTeto, receitaMensalDoPiso, aoBaterOTetoGravado,
  divisorDoMarkup, precoDaHora, precoEnviado,
} from '@/lib/budget/cobrancaPorHora';
import { OPCOES_AO_BATER_O_TETO, ROTULO_AO_BATER_O_TETO } from '@/lib/budget/cobrancaPorHora.constants';
import { formatCurrency, formatPercent } from '@/lib/formatters';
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

function Valor(props: { rotulo: string; valor: number; forte?: boolean }) {
  const { rotulo, valor, forte = false } = props;
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{rotulo}</span>
      <p className={cn('h-10 py-2 text-sm tabular-nums', forte && 'font-semibold')}>{formatCurrency(valor)}</p>
    </div>
  );
}

function CampoDeHoras(props: { id: string; rotulo: string; valor: number | null | undefined; invalido: boolean; onValor: (v: number | null) => void }) {
  const { id, rotulo, valor, invalido, onValor } = props;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input id={id} type="number" min={0} step={1} value={textoDasHoras(valor)} aria-invalid={invalido}
        onChange={(e) => onValor(horasDigitadas(e.target.value))} className={cn('text-right', invalido && 'border-destructive')} />
    </div>
  );
}

/** Um cargo (US-0076): Custo da Hora, preço da hora pelo markup, desconto por hora, preço ao cliente, piso e teto. */
function CargoDaHora(props: PropsDoCargoDaHora) {
  const { cargo, onCargo, divisor } = props;
  const invalido = pisoAcimaDoTeto(cargo);
  const id = cargo.tempId;
  return (
    <div className="grid gap-3 border-b py-3 last:border-b-0 sm:grid-cols-[1fr_7rem_8rem_7rem_5rem_5rem] sm:items-end">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{nomeDoCargo(cargo.roleName, cargo.seniority, SENIORITY_OPTIONS)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">Custo da Hora {formatCurrency(cargo.hourlyRate)}</p>
      </div>
      <Valor rotulo="Preço da hora" valor={precoDaHora(cargo.hourlyRate, divisor)} />
      <div className="grid gap-1.5">
        <Label htmlFor={`desconto-${id}`}>Desconto/h</Label>
        <CurrencyInput id={`desconto-${id}`} value={cargo.descontoHora ?? 0} onValueChange={(v) => onCargo({ ...cargo, descontoHora: v })} />
      </div>
      <Valor rotulo="Preço ao cliente" valor={precoEnviado(cargo, divisor)} forte />
      <CampoDeHoras id={`piso-${id}`} rotulo="Piso (h)" valor={cargo.pisoHorasMes} invalido={invalido} onValor={(v) => onCargo({ ...cargo, pisoHorasMes: v })} />
      <CampoDeHoras id={`teto-${id}`} rotulo="Teto (h)" valor={cargo.tetoHorasMes} invalido={invalido} onValor={(v) => onCargo({ ...cargo, tetoHorasMes: v })} />
      {invalido && <p role="alert" className="text-xs text-destructive sm:col-span-6">Piso acima do teto</p>}
    </div>
  );
}

/** A margem líquida do markup: muda o preço da hora de todos os cargos. */
function CampoDaMargem(props: { margem: number; minimo: number; onMargem: (v: number) => void; valor: number }) {
  const { margem, minimo, onMargem, valor } = props;
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <Label htmlFor="margem-da-hora" className="font-normal text-muted-foreground">Margem líquida (mín. {formatPercent(minimo)})</Label>
      <div className="flex items-center gap-2">
        <Input id="margem-da-hora" type="number" min={0} max={100} step={0.1} className="h-8 w-20 text-right" value={margem}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) onMargem(v); }}
          onBlur={(e) => onMargem(Math.max(0, Math.min(parseFloat(e.target.value) || 0, 100)))} />
        <span className="text-muted-foreground">%</span>
        <span className="w-28 text-right tabular-nums">{formatCurrency(valor)}</span>
      </div>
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

/** Passo 3 da cobrança por hora (US-0061, US-0076): preço por cargo pelo Custo da Hora, o combinado e a receita do piso. */
export function CobrancaPorHora(props: PropsDaCobrancaPorHora) {
  const { cargos, onCargos, aoBaterOTeto, onAoBaterOTeto, calculo, meses, administrativas, impostos, comissao, comissaoMaxima, minimo, margem, onMargem } = props;
  const divisor = divisorDoMarkup({ impostos, administrativas, comissao, margem });
  const trocar = (novo: (typeof cargos)[number]) => onCargos(cargos.map((c) => (c.tempId === novo.tempId ? novo : c)));
  return (
    <div className="space-y-6">
      <div>
        <p className="ui-label mb-1">Cargos</p>
        {cargos.map((c) => <CargoDaHora key={c.tempId} cargo={c} onCargo={trocar} divisor={divisor} />)}
      </div>
      <AoBaterOTetoCampo valor={aoBaterOTeto} onValor={onAoBaterOTeto} />
      <div className="space-y-1 rounded-lg border p-4">
        <p className="ui-label mb-2">Receita pelo piso</p>
        <Linha rotulo="Receita do piso/mês" valor={formatCurrency(receitaMensalDoPiso(cargos, divisor))} />
        <Linha rotulo={`Receita do piso · ${meses} ${meses === 1 ? 'mês' : 'meses'}`} valor={formatCurrency(calculo.finalTotal)} forte />
        {calculo.discount > 0 && <Linha rotulo="Descontos" valor={`- ${formatCurrency(calculo.discount)}`} />}
        <Linha rotulo="Custo do piso" valor={`- ${formatCurrency(calculo.totalCost)}`} />
        <Linha rotulo={`Impostos (${formatPercent(impostos)})`} valor={`- ${formatCurrency(calculo.taxes)}`} />
        <Linha rotulo={`Desp. administrativas (${formatPercent(administrativas)})`} valor={`- ${formatCurrency(calculo.adminExpenses)}`} />
        <Linha rotulo={`Comissões (${formatPercent(comissao)} · máx. ${formatPercent(comissaoMaxima)})`} valor={`- ${formatCurrency(calculo.commission)}`} />
        <CampoDaMargem margem={margem} minimo={minimo} onMargem={onMargem} valor={calculo.netMargin} />
        <Linha rotulo="Margem efetiva" valor={formatPercent(calculo.effectiveMarginPercent)} alerta={calculo.effectiveMarginPercent < minimo} forte />
      </div>
    </div>
  );
}

/** Na página do orçamento: preço ao cliente, piso e teto de cada cargo e o combinado do teto. */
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
