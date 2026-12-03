import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useFinancialSettings } from '@/hooks/useFinancialSettings';
import { useOrcamentoDoAditivo, useRegistrarAditivo } from '@/hooks/useAditivos';
import { MAXIMO_DE_PARCELAS_NOVAS, ROTULO_DO_PRAZO, ROTULO_DO_SENTIDO } from '@/lib/projetos/aditivo.constants';
import {
  FORMULARIO_VAZIO, aditivoIncompleto, despesasDoOrcamento, entradaDoAditivo, margemDoAditivo, parcelasSugeridas, valorDaParcelaCombinada, valorDoAditivo,
} from '@/lib/projetos/aditivo';
import { formatCurrency } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { FormularioDoAditivo, ParcelaDoAditivo, PrazoDoAditivo, PropsDoRegistrarAditivo, SentidoDoAditivo } from '@/types/aditivo';

function Escolha<T extends string>(props: { valor: T; rotulos: Readonly<Record<T, string>>; onValor: (v: T) => void; rotulo: string }) {
  const { valor, rotulos, onValor, rotulo } = props;
  return (
    <ToggleGroup type="single" variant="outline" value={valor} aria-label={rotulo} onValueChange={(v) => v && onValor(v as T)} className="justify-start">
      {(Object.keys(rotulos) as T[]).map((k) => <ToggleGroupItem key={k} value={k}>{rotulos[k]}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}

function ParcelasNovas(props: { parcelas: ParcelaDoAditivo[]; onParcelas: (p: ParcelaDoAditivo[]) => void }) {
  const { parcelas, onParcelas } = props;
  const trocar = (i: number, parte: Partial<ParcelaDoAditivo>) => onParcelas(parcelas.map((p, j) => (j === i ? { ...p, ...parte } : p)));
  return (
    <div className="space-y-2">
      {parcelas.map((p, i) => (
        <div key={i} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-2">
          <span className="text-sm tabular-nums text-muted-foreground">{i + 1}</span>
          <Input type="date" aria-label={`Data da parcela ${i + 1}`} value={p.due_date} onChange={(e) => trocar(i, { due_date: e.target.value })} />
          <CurrencyInput aria-label={`Valor da parcela ${i + 1}`} value={p.value} onValueChange={(value) => trocar(i, { value })} />
        </div>
      ))}
    </div>
  );
}

function CamposDoValor(props: { f: FormularioDoAditivo; mudar: (p: Partial<FormularioDoAditivo>) => void; onQuantidade: (n: number) => void }) {
  const { f, mudar, onQuantidade } = props;
  if (f.prazo === 'dentro') {
    return (
      <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
        <Escolha valor={f.sentido} rotulos={ROTULO_DO_SENTIDO} onValor={(sentido: SentidoDoAditivo) => mudar({ sentido })} rotulo="Sentido" />
        <div className="grid gap-1.5">
          <Label htmlFor="aditivo-valor">Valor</Label>
          <CurrencyInput id="aditivo-valor" value={f.valor} onValueChange={(v) => mudar({ valor: v })} />
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor="aditivo-quantidade">Parcelas novas</Label>
        <Input id="aditivo-quantidade" type="number" min={1} max={MAXIMO_DE_PARCELAS_NOVAS} value={f.quantidade} className="w-24"
          onChange={(e) => onQuantidade(Number(e.target.value) || 0)} />
      </div>
      <ParcelasNovas parcelas={f.parcelas} onParcelas={(parcelas) => mudar({ parcelas })} />
    </>
  );
}

function ResumoDoAditivo(props: { valor: number; margem: number | null; minimo: number }) {
  const { valor, margem, minimo } = props;
  return (
    <div className="space-y-1 rounded-lg border p-3 text-sm">
      <div className="flex justify-between"><span className="text-muted-foreground">Valor do aditivo</span><span className="font-semibold tabular-nums">{formatCurrency(valor)}</span></div>
      {margem != null && (
        <div className="flex justify-between">
          <span className="text-muted-foreground">Margem (mín. {minimo}%)</span>
          <span className={cn('tabular-nums', margem < minimo && 'text-destructive')}>{margem.toFixed(1)}%</span>
        </div>
      )}
    </div>
  );
}

/** Registrar aditivo (US-0064): valor, prazo ou horas, e o motivo. O GP registra e aprova. */
export function RegistrarAditivoDialog(props: PropsDoRegistrarAditivo) {
  const { project, open, onOpenChange } = props;
  const [f, setF] = useState<FormularioDoAditivo>(FORMULARIO_VAZIO);
  const { data: orcamento } = useOrcamentoDoAditivo(project.budget_id);
  const { data: settings } = useFinancialSettings();
  const registrar = useRegistrarAditivo();
  const combinada = valorDaParcelaCombinada(orcamento, project);
  useEffect(() => { if (open) setF(FORMULARIO_VAZIO); }, [open]);
  const mudar = (parte: Partial<FormularioDoAditivo>) => setF((atual) => ({ ...atual, ...parte }));
  const mudarQuantidade = (quantidade: number) => mudar({ quantidade, parcelas: parcelasSugeridas(project, quantidade, combinada) });
  const mudarPrazo = (prazo: PrazoDoAditivo) => mudar({ prazo, parcelas: prazo === 'mais_prazo' ? parcelasSugeridas(project, f.quantidade, combinada) : [] });
  const valor = valorDoAditivo(f);
  const margem = margemDoAditivo(valor, f.custo, despesasDoOrcamento(orcamento));
  const minimo = Number(settings?.net_margin_percent ?? 0);
  const salvar = () => registrar.mutate(entradaDoAditivo(project.id, f), { onSuccess: () => onOpenChange(false) });
  const bloqueado = aditivoIncompleto(f) || registrar.isPending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Registrar aditivo</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <Escolha valor={f.prazo} rotulos={ROTULO_DO_PRAZO} onValor={mudarPrazo} rotulo="Prazo" />
          <CamposDoValor f={f} mudar={mudar} onQuantidade={mudarQuantidade} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="aditivo-custo">Custo previsto</Label>
              <CurrencyInput id="aditivo-custo" value={f.custo} onValueChange={(custo) => mudar({ custo })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="aditivo-horas">Horas</Label>
              <Input id="aditivo-horas" type="number" min={0} step={1} value={f.horas} onChange={(e) => mudar({ horas: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="aditivo-motivo">Motivo</Label>
            <Textarea id="aditivo-motivo" value={f.motivo} onChange={(e) => mudar({ motivo: e.target.value })} />
          </div>
          <ResumoDoAditivo valor={valor} margem={margem} minimo={minimo} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={bloqueado}>Registrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
