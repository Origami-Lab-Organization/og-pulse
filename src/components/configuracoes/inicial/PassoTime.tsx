import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RodapeDoPasso } from '@/components/configuracoes/inicial/RodapeDoPasso';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CONFIGURACAO_MINIMA_KEY } from '@/hooks/useConfiguracaoMinima';
import { MEU_CADASTRO_KEY, useMeuCadastroNoTime } from '@/hooks/useEmpresa';
import { ROTULO_DO_VALOR } from '@/lib/configuracoes/configuracaoInicial';
import { configuracaoInicialService } from '@/services/configuracaoInicialService';
import { CONTRACT_TYPE_LABELS, type ContractType } from '@/types/employee';
import type { MeuCadastroInicial, PassoInicialProps } from '@/types/configuracaoInicial';

/** Passo 3, Você no time: o próprio cadastro (cargo, vínculo e valor mensal) e convites (US-0067). */
export function PassoTime(props: PassoInicialProps) {
  const { onConcluir, onVoltar, onPular } = props;
  const { can } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: cadastro } = useMeuCadastroNoTime(true);
  const [form, setForm] = useState<MeuCadastroInicial>({ cargo: '', vinculo: 'SOCIO', valorMensal: 0 });

  useEffect(() => {
    if (!cadastro) return;
    setForm((f) => ({ ...f, cargo: cadastro.cargo ?? f.cargo, vinculo: (cadastro.vinculo as ContractType) ?? f.vinculo }));
  }, [cadastro]);

  const salvar = useMutation({
    mutationFn: () => configuracaoInicialService.salvarMeuCadastro(cadastro!.employeeId, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_MINIMA_KEY] });
      queryClient.invalidateQueries({ queryKey: [MEU_CADASTRO_KEY] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      // A versão nova muda o custo/hora: mesmas chaves que a edição da ficha renova após um marco.
      for (const chave of ['employee-versions', 'payroll-history-versions', 'project-member-months', 'timesheets-by-members', 'project']) {
        queryClient.invalidateQueries({ queryKey: [chave] });
      }
      onConcluir();
    },
    onError: (e: Error) => toast({ title: 'Não foi possível salvar', description: e.message, variant: 'destructive' }),
  });

  const pronto = !!cadastro && !!form.cargo.trim() && form.valorMensal > 0;
  return (
    <>
      <DialogTitle className="text-xl">Você no time</DialogTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="inicial-cargo" className="text-xs text-muted-foreground">
            Cargo
          </Label>
          <Input id="inicial-cargo" value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} aria-required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inicial-vinculo" className="text-xs text-muted-foreground">
            Vínculo
          </Label>
          <Select value={form.vinculo} onValueChange={(v) => setForm({ ...form, vinculo: v as ContractType })}>
            <SelectTrigger id="inicial-vinculo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(CONTRACT_TYPE_LABELS) as ContractType[]).map((c) => (
                <SelectItem key={c} value={c}>
                  {CONTRACT_TYPE_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inicial-valor" className="text-xs text-muted-foreground">
            {ROTULO_DO_VALOR[form.vinculo]}
          </Label>
          <CurrencyInput id="inicial-valor" value={form.valorMensal} onValueChange={(v) => setForm({ ...form, valorMensal: v })} />
        </div>
      </div>
      {can('pessoa:administrar') && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => window.open('/employees/new', '_blank', 'noopener')}>
            <UserPlus aria-hidden className="h-4 w-4" />
            Convidar pessoas
          </Button>
        </div>
      )}
      <RodapeDoPasso
        onVoltar={onVoltar}
        onPular={onPular}
        onConfirmar={() => salvar.mutate()}
        confirmar="Confirmar"
        podeConfirmar={pronto}
        confirmando={salvar.isPending}
      />
    </>
  );
}
