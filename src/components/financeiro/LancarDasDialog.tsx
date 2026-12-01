import { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useSalvarDas } from '@/hooks/useImpostos';
import {
  aliquotaDoLancamento,
  aliquotaEfetiva,
  comDadosLidos,
  lancamentoDoDas,
  lancamentoValido,
  lancamentoVazio,
  numeroDoTexto,
  percentual,
} from '@/lib/financeiro/impostos';
import { lerDas } from '@/lib/financeiro/leituraDoDas';
import { cn } from '@/lib/utils';
import { TipoDoArquivoDoDas } from '@/types/impostos';
import type {
  ArquivoDoDasProps,
  CampoLidoProps,
  CamposDoLancamentoProps,
  DadosLidosDoDas,
  LancamentoDoDas,
  LancarDasDialogProps,
} from '@/types/impostos';

/**
 * Lançar o DAS do mês (US-0072): com o PDF, o Pulse lê apuração, vencimento e valor (e a receita,
 * se for o extrato do PGDAS-D); sem o PDF, a pessoa digita. A alíquota efetiva sai do valor ÷
 * receita bruta, ou é informada direto. Um lançamento por apuração: lançar de novo corrige.
 */

const LIMITE_DO_PDF = 5 * 1024 * 1024;

function ArquivoDoDas(props: ArquivoDoDasProps) {
  const { arquivo, lendo, onArquivo } = props;
  const entrada = useRef<HTMLInputElement>(null);
  if (arquivo) {
    return (
      <div className="flex items-center gap-3 rounded-lg border px-3.5 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          {lendo ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <FileText aria-hidden className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{arquivo.name}</span>
          <span className="text-xs text-muted-foreground">{Math.ceil(arquivo.size / 1024)} KB</span>
        </span>
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Tirar o PDF" onClick={() => onArquivo(null)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => entrada.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onArquivo(e.dataTransfer.files?.[0] ?? null);
      }}
      className="flex items-center gap-3 rounded-lg border border-dashed border-input bg-background px-3.5 py-3 text-left text-muted-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Upload aria-hidden className="h-5 w-5 shrink-0" />
      <span className="flex-1">
        <span className="block font-semibold text-foreground">Escolher o PDF do DAS</span>
        <span className="text-xs">opcional · preenche os campos</span>
      </span>
      <input
        ref={entrada}
        type="file"
        accept={TipoDoArquivoDoDas.PDF}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onArquivo(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
    </button>
  );
}

function CampoLido(props: CampoLidoProps) {
  const { id, rotulo, lido, children } = props;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="flex items-center justify-between text-xs text-muted-foreground">
        {rotulo}
        {lido && <span className="rounded-full bg-success-subtle px-2 py-px text-[11px] font-semibold text-success-emphasis">lido do PDF</span>}
      </Label>
      {children}
    </div>
  );
}

function CamposDoLancamento(props: CamposDoLancamentoProps) {
  const { lancamento: l, lidos, onChange } = props;
  const calculada = aliquotaEfetiva(numeroDoTexto(l.valor), numeroDoTexto(l.receitaBruta));
  const texto = (campo: keyof LancamentoDoDas) => (e: React.ChangeEvent<HTMLInputElement>) => onChange(campo, e.target.value);
  return (
    <div className="grid grid-cols-2 gap-3.5">
      <CampoLido id="das-apuracao" rotulo="Apuração" lido={lidos.has('apuracao')}>
        <Input id="das-apuracao" type="month" value={l.apuracao} onChange={texto('apuracao')} className="font-mono" />
      </CampoLido>
      <CampoLido id="das-vencimento" rotulo="Vencimento" lido={lidos.has('vencimento')}>
        <Input id="das-vencimento" type="date" value={l.vencimento} onChange={texto('vencimento')} className="font-mono" />
      </CampoLido>
      <CampoLido id="das-valor" rotulo="Valor do DAS" lido={lidos.has('valor')}>
        <Input id="das-valor" inputMode="decimal" placeholder="0,00" value={l.valor} onChange={texto('valor')} className="text-right font-mono" />
      </CampoLido>
      <CampoLido id="das-receita" rotulo="Receita bruta do mês" lido={lidos.has('receitaBruta')}>
        <Input id="das-receita" inputMode="decimal" placeholder="0,00" value={l.receitaBruta} onChange={texto('receitaBruta')} className="text-right font-mono" />
      </CampoLido>
      <div className="col-span-2 flex items-center justify-between gap-4 rounded-lg bg-muted/60 px-4 py-3">
        <Label htmlFor="das-aliquota" className="text-sm font-normal text-muted-foreground">
          Alíquota efetiva
        </Label>
        <div className="relative w-36">
          <Input
            id="das-aliquota"
            inputMode="decimal"
            value={l.aliquota}
            placeholder={calculada === null ? '0,00' : calculada.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            onChange={texto('aliquota')}
            className="h-10 bg-card pr-8 text-right font-mono text-lg font-semibold placeholder:text-foreground"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">%</span>
        </div>
      </div>
    </div>
  );
}

function useLeituraDoPdf(aoLer: (lidos: DadosLidosDoDas) => void) {
  const { toast } = useToast();
  const [lendo, setLendo] = useState(false);
  const ler = async (arquivo: File) => {
    setLendo(true);
    try {
      aoLer(await lerDas(arquivo));
    } catch {
      toast({ title: 'Não deu para ler este PDF', description: 'Preencha os campos à mão.', variant: 'destructive' });
    } finally {
      setLendo(false);
    }
  };
  return { lendo, ler };
}

export function LancarDasDialog(props: LancarDasDialogProps) {
  const { open, onOpenChange, das } = props;
  const { toast } = useToast();
  const salvar = useSalvarDas();
  const [lancamento, setLancamento] = useState<LancamentoDoDas>(() => lancamentoVazio(new Date()));
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lidos, setLidos] = useState<Set<keyof DadosLidosDoDas>>(new Set());
  const { lendo, ler } = useLeituraDoPdf((dados) => {
    setLancamento((atual) => comDadosLidos(atual, dados));
    setLidos(new Set((Object.keys(dados) as (keyof DadosLidosDoDas)[]).filter((k) => dados[k])));
  });

  useEffect(() => {
    if (!open) return;
    setLancamento(das ? lancamentoDoDas(das) : lancamentoVazio(new Date()));
    setArquivo(null);
    setLidos(new Set());
  }, [open, das]);

  const escolher = (novo: File | null) => {
    if (novo && (novo.type !== TipoDoArquivoDoDas.PDF || novo.size > LIMITE_DO_PDF)) {
      toast({ title: 'Envie o PDF do DAS, até 5 MB', variant: 'destructive' });
      return;
    }
    setArquivo(novo);
    setLidos(new Set());
    if (novo) void ler(novo);
  };

  const alterar = (campo: keyof LancamentoDoDas, valor: string) => setLancamento((atual) => ({ ...atual, [campo]: valor }));
  const aliquota = aliquotaDoLancamento(lancamento);
  const ocupado = lendo || salvar.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{das ? 'Corrigir DAS' : 'Lançar DAS'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <ArquivoDoDas arquivo={arquivo} lendo={lendo} onArquivo={escolher} />
          <CamposDoLancamento lancamento={lancamento} lidos={lidos} onChange={alterar} />
          <label className={cn('flex items-center gap-2.5 text-sm', aliquota === null && 'text-muted-foreground')}>
            <Checkbox
              checked={lancamento.usarNosOrcamentos}
              disabled={aliquota === null}
              onCheckedChange={(v) => setLancamento((atual) => ({ ...atual, usarNosOrcamentos: v === true }))}
            />
            Usar {aliquota === null ? 'esta alíquota' : percentual(aliquota)} nos próximos orçamentos
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvar.isPending}>
            Cancelar
          </Button>
          <Button
            disabled={ocupado || !lancamentoValido(lancamento)}
            onClick={() =>
              salvar.mutate({ lancamento, arquivo, pdfAtual: das?.pdfPath ?? null }, { onSuccess: () => onOpenChange(false) })
            }
          >
            {salvar.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
