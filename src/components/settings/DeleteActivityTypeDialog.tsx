import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import type { DeleteActivityTypeDialogProps } from '@/types/atividadeInterna';

/** Excluir uma atividade da empresa (a padrão do Pulse não se exclui): confirmação com o botão vermelho. */
export function DeleteActivityTypeDialog(props: DeleteActivityTypeDialogProps) {
  const { open, onOpenChange, activityType, onConfirm, isDeleting } = props;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir atividade</AlertDialogTitle>
          <AlertDialogDescription>
            Tem certeza que deseja excluir <strong>{activityType?.name}</strong>? Todos os lançamentos de horas
            associados serão permanentemente removidos. Esta ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isDeleting} className={buttonVariants({ variant: 'destructive' })}>
            {isDeleting ? 'Excluindo...' : 'Excluir'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
