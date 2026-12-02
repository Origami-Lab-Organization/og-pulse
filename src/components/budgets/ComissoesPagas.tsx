import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ProspectCompanySelect } from '@/components/prospeccao/ProspectCompanySelect';
import { useEmpresaDoPulse } from '@/hooks/useComissaoPorIndicacao';
import { useComissoesGravadas } from '@/hooks/useComissoesPagas';
import { useEmployeeDirectory, useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { ROTULO_DA_FORMA, ROTULO_DO_BENEFICIARIO } from '@/lib/budget/custosDoOrcamento.constants';
import {
  NOVA_COMISSAO, comissaoAcimaDoMaximo, comissaoGravada, comissaoIncompleta, somaDosPercentuais, somaDosValores, valorDaComissao,
} from '@/lib/budget/custosDoOrcamento';
import { formatCurrency } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { ProspectCompanyDB } from '@/types/prospect';
import type {
  BeneficiarioDaComissao, ComissaoPaga, FormaDaComissao, PropsDaComissaoPaga, PropsDasComissoesPagas,
} from '@/types/custosDoOrcamento';

function Parceiro(props: { id: string | null; onId: (id: string | null) => void }) {
  const { id, onId } = props;
  const { data: salva } = useEmpresaDoPulse(id);
  const [escolhida, setEscolhida] = useState<ProspectCompanyDB | null>(null);
  const valor = escolhida?.id === id ? escolhida : (salva ?? null);
  return <ProspectCompanySelect value={valor} onChange={(e) => { setEscolhida(e); onId(e?.id ?? null); }} />;
}

function Pessoa(props: { id: string | null; onId: (id: string) => void }) {
  const { id, onId } = props;
  const { data: pessoas = [] } = useEmployeeDirectory();
  return (
    <Select value={id ?? undefined} onValueChange={onId}>
      <SelectTrigger aria-label="Quem vendeu" className="h-9"><SelectValue /></SelectTrigger>
      <SelectContent>
        {pessoas.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Uma comissão: o beneficiário (parceiro ou quem vendeu) e o percentual da receita ou o valor. */
function ComissaoPagaLinha(props: PropsDaComissaoPaga) {
  const { comissao: c, onComissao, onRemover, receita } = props;
  const mudar = (parte: Partial<ComissaoPaga>) => onComissao({ ...c, ...parte });
  return (
    <div className={cn('space-y-2 rounded-lg border bg-card p-3', comissaoIncompleta(c) && 'border-destructive')}>
      <div className="grid gap-2 sm:grid-cols-[10rem_1fr_auto] sm:items-center">
      <Select value={c.beneficiario} onValueChange={(v) => mudar({ beneficiario: v as BeneficiarioDaComissao, empresaId: null, employeeId: null })}>
        <SelectTrigger aria-label="Beneficiário" className="h-9"><SelectValue /></SelectTrigger>
        <SelectContent>
          {(Object.keys(ROTULO_DO_BENEFICIARIO) as BeneficiarioDaComissao[]).map((b) => <SelectItem key={b} value={b}>{ROTULO_DO_BENEFICIARIO[b]}</SelectItem>)}
        </SelectContent>
      </Select>
      {c.beneficiario === 'parceiro'
        ? <Parceiro id={c.empresaId} onId={(empresaId) => mudar({ empresaId })} />
        : <Pessoa id={c.employeeId} onId={(employeeId) => mudar({ employeeId })} />}
      <Button type="button" variant="ghost" size="icon" aria-label="Remover" onClick={onRemover}><X className="h-4 w-4" /></Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[10rem_8rem_1fr] sm:items-center">
      <Select value={c.forma} onValueChange={(v) => mudar({ forma: v as FormaDaComissao })}>
        <SelectTrigger aria-label="Forma" className="h-9"><SelectValue /></SelectTrigger>
        <SelectContent>
          {(Object.keys(ROTULO_DA_FORMA) as FormaDaComissao[]).map((f) => <SelectItem key={f} value={f}>{ROTULO_DA_FORMA[f]}</SelectItem>)}
        </SelectContent>
      </Select>
      {c.forma === 'valor'
        ? <CurrencyInput aria-label="Valor" value={c.valor} className="h-9" onValueChange={(valor) => mudar({ valor })} />
        : <Input aria-label="Percentual" type="number" min={0} max={100} step={0.1} value={c.percentual} className="h-9 text-right"
            onChange={(e) => mudar({ percentual: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} />}
      <span className="text-right text-sm tabular-nums text-muted-foreground">{formatCurrency(valorDaComissao(c, receita))}</span>
      </div>
    </div>
  );
}

/** Comissões pagas (US-0063): a soma até o máximo da configuração; acima, a aprovação do admin. */
export function ComissoesPagas(props: PropsDasComissoesPagas) {
  const { comissoes, onComissoes, receita, maximo } = props;
  const trocar = (nova: ComissaoPaga) => onComissoes(comissoes.map((c) => (c.tempId === nova.tempId ? nova : c)));
  const valores = somaDosValores(comissoes);
  const percentual = somaDosPercentuais(comissoes);
  const acima = comissaoAcimaDoMaximo({ percentual, valores, receita, maximo });
  const total = comissoes.reduce((soma, c) => soma + valorDaComissao(c, receita), 0);
  return (
    <div className="space-y-2">
      {comissoes.map((c) => (
        <ComissaoPagaLinha key={c.tempId} comissao={c} onComissao={trocar} receita={receita}
          onRemover={() => onComissoes(comissoes.filter((x) => x.tempId !== c.tempId))} />
      ))}
      <Button type="button" variant="outline" className="w-full border-dashed" onClick={() => onComissoes([...comissoes, NOVA_COMISSAO()])}>
        <Plus className="mr-1.5 h-4 w-4" /> Adicionar comissão
      </Button>
      {comissoes.length > 0 && (
        <div className="flex items-center justify-between border-t pt-2 text-sm">
          <span className={cn('text-muted-foreground', acima && 'text-destructive')}>Total das comissões (máx. {maximo}% da receita)</span>
          <span className={cn('font-semibold tabular-nums', acima && 'text-destructive')}>{formatCurrency(total)}</span>
        </div>
      )}
    </div>
  );
}

function NomeDoBeneficiario(props: { comissao: ComissaoPaga }) {
  const { comissao } = props;
  const { data: empresa } = useEmpresaDoPulse(comissao.empresaId);
  const { byId } = useEmployeeDirectoryMap();
  const pessoa = comissao.employeeId ? byId.get(comissao.employeeId) : undefined;
  return <span className="truncate">{empresa?.name ?? pessoa?.nome ?? '—'}</span>;
}

/** Na página do orçamento: cada comissão paga, com o beneficiário. */
export function ComissoesPagasNoDetalhe(props: { budgetId: string; receita: number }) {
  const { budgetId, receita } = props;
  const { data = [] } = useComissoesGravadas(budgetId);
  if (data.length === 0) return null;
  return (
    <div className="space-y-1 border-t pt-3">
      <p className="ui-label mb-1">Comissões pagas</p>
      {data.map(comissaoGravada).map((c) => (
        <div key={c.tempId} className="flex items-center justify-between gap-3 py-1 text-sm">
          <NomeDoBeneficiario comissao={c} />
          <span className="tabular-nums">{c.forma === 'valor' ? formatCurrency(c.valor) : `${c.percentual}% · ${formatCurrency(valorDaComissao(c, receita))}`}</span>
        </div>
      ))}
    </div>
  );
}
