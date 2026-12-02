import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useCandidatosASuperAdmin, useTransferirSuperAdmin } from '@/hooks/useSuperAdmin';
import type { ListaDeCandidatosProps, TransferirSuperAdminDialogProps } from '@/types/superAdmin';

function ListaDeCandidatos(props: ListaDeCandidatosProps) {
  const { carregando, candidatos, escolhido, onEscolher } = props;
  if (carregando) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }
  if (candidatos.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nenhum outro administrador ativo</p>;
  }
  return (
    <RadioGroup value={escolhido} onValueChange={onEscolher} aria-label="Administrador" className="gap-0">
      {candidatos.map((c) => (
        <Label
          key={c.userId}
          htmlFor={`sa-${c.userId}`}
          className="flex cursor-pointer items-center gap-3 border-t px-1 py-2.5 font-normal first:border-t-0"
        >
          <RadioGroupItem id={`sa-${c.userId}`} value={c.userId} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{c.nome}</span>
            {c.cargo && <span className="block truncate text-xs text-muted-foreground">{c.cargo}</span>}
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}

/**
 * Transferir o papel de super-admin (US-0066, cenário 2). Só o super-admin abre; o banco confere de
 * novo (`transferir_super_admin`) que quem pede é ele e que o escolhido é administrador ativo.
 */
export function TransferirSuperAdminDialog(props: TransferirSuperAdminDialogProps) {
  const { open, onOpenChange } = props;
  const { data: candidatos = [], isLoading } = useCandidatosASuperAdmin(open);
  const transferir = useTransferirSuperAdmin();
  const [escolhido, setEscolhido] = useState('');
  const primeiroNome = candidatos.find((c) => c.userId === escolhido)?.nome.split(' ')[0];
  const rotulo = primeiroNome ? `Transferir para ${primeiroNome}` : 'Transferir';

  const fechar = (proximo: boolean) => {
    if (!proximo) setEscolhido('');
    onOpenChange(proximo);
  };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transferir super-admin</DialogTitle>
          <DialogDescription className="sr-only">Escolha o administrador que recebe o papel</DialogDescription>
        </DialogHeader>

        <ListaDeCandidatos carregando={isLoading} candidatos={candidatos} escolhido={escolhido} onEscolher={setEscolhido} />

        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)} disabled={transferir.isPending}>
            Cancelar
          </Button>
          <Button
            disabled={!escolhido || transferir.isPending}
            onClick={() => transferir.mutate(escolhido, { onSuccess: () => fechar(false) })}
          >
            {transferir.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {rotulo}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
