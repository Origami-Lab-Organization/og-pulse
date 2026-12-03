import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useInformarCnpjDeFaturamento } from '@/hooks/useGanhoComProjeto';
import { formatCNPJ, validateCNPJ } from '@/lib/masks';
import { cnpjDeFaturamentoPendente, cnpjInvalido } from '@/lib/prospecting/ganhoComProjeto';
import type { PropsDoCnpjDoProjeto, PropsDoInformarCnpjDialog } from '@/types/ganhoComProjeto';
import type { PropsDoBotaoDoCnpj, PropsDoVisivel } from '@/types/acoesDoProjetoDoGanho';

/**
 * O CNPJ de faturamento do projeto que nasceu do Ganho (US-0093): pendente até alguém informar, e
 * a primeira NF não sai sem ele (o banco trava). Informa quem gere o projeto, o financeiro que
 * concilia e o comercial — a mesma regra de `informar_cnpj_de_faturamento`.
 */
export function CnpjDeFaturamento({ projectId, projeto, podeGerir }: PropsDoCnpjDoProjeto) {
  const podeInformar = usePodeInformarCnpj(podeGerir);
  const [aberto, setAberto] = useState(false);
  if (!projeto.nasceu_do_ganho) return null;
  const pendente = cnpjDeFaturamentoPendente(projeto);
  return (
    <div>
      <p className="ol-label mb-0.5 text-muted-foreground">CNPJ de faturamento</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-medium text-foreground">{cnpjNaTela(projeto.cnpj_de_faturamento)}</span>
        <EtiquetaPendente visivel={pendente} />
        <BotaoDoCnpj visivel={podeInformar} pendente={pendente} onClick={() => setAberto(true)} />
      </div>
      <InformarCnpjDialog
        projectId={projectId}
        cnpjAtual={projeto.cnpj_de_faturamento ?? null}
        open={aberto}
        onOpenChange={setAberto}
      />
    </div>
  );
}

/** A mesma regra de `informar_cnpj_de_faturamento`: quem gere, o financeiro que concilia e o comercial. */
function usePodeInformarCnpj(podeGerir: boolean) {
  const { can } = useAuth();
  return podeGerir || can('conciliacao:receber') || can('prospeccao:editar');
}

const cnpjNaTela = (cnpj: string | null | undefined) => (cnpj ? formatCNPJ(cnpj) : '—');

function EtiquetaPendente({ visivel }: PropsDoVisivel) {
  if (!visivel) return null;
  return <Badge variant="outline" className="border-warning text-warning-emphasis">Pendente</Badge>;
}

function BotaoDoCnpj({ visivel, pendente, onClick }: PropsDoBotaoDoCnpj) {
  if (!visivel) return null;
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      {pendente ? 'Informar' : 'Trocar'}
    </Button>
  );
}

function InformarCnpjDialog({ projectId, cnpjAtual, open, onOpenChange }: PropsDoInformarCnpjDialog) {
  const [cnpj, setCnpj] = useState(cnpjAtual ?? '');
  const informar = useInformarCnpjDeFaturamento();
  useEffect(() => {
    if (open) setCnpj(cnpjAtual ?? '');
  }, [open, cnpjAtual]);
  const invalido = cnpjInvalido(cnpj);
  const salvar = () => informar.mutate({ projectId, cnpj }, { onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>CNPJ de faturamento</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="projeto-cnpj">CNPJ</Label>
          <Input
            id="projeto-cnpj"
            inputMode="numeric"
            value={formatCNPJ(cnpj)}
            aria-invalid={invalido}
            aria-describedby={invalido ? 'projeto-cnpj-erro' : undefined}
            onChange={(e) => setCnpj(e.target.value.replace(/\D/g, '').slice(0, 14))}
          />
          {invalido && (
            <p id="projeto-cnpj-erro" role="alert" className="text-xs text-destructive">
              CNPJ inválido
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={informar.isPending}>
            Cancelar
          </Button>
          <Button onClick={salvar} carregando={informar.isPending} disabled={!validateCNPJ(cnpj)}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
