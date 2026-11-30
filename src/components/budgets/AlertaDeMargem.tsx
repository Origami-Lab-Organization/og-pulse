import { Checkbox } from '@/components/ui/checkbox';
import type { PropsDoAlertaDeMargem } from '@/types/alertaDeMargem';

/** Margem abaixo do mínimo: o admin confirma na hora; quem não é admin pede a aprovação ao salvar. */
export function AlertaDeMargem(props: PropsDoAlertaDeMargem) {
  const { abaixo, margem, minimo, isAdmin, confirmado, onConfirmado } = props;
  if (!abaixo) return null;
  return (
    <div className="rounded-lg border border-destructive bg-destructive/5 p-4 space-y-3">
      <p className="text-sm text-destructive font-medium">
        Margem efetiva ({margem.toFixed(1)}%) abaixo do mínimo ({minimo}%).
      </p>
      {isAdmin ? (
        <div className="flex items-center gap-2">
          <Checkbox id="margin-override" checked={confirmado} onCheckedChange={(c) => onConfirmado(c === true)} />
          <label htmlFor="margin-override" className="text-sm cursor-pointer">Aprovar margem abaixo do mínimo configurado</label>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Ao salvar, uma solicitação de aprovação será enviada automaticamente aos administradores.
        </p>
      )}
    </div>
  );
}
