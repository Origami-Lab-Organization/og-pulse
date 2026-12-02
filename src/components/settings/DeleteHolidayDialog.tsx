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
import { useDeleteHoliday } from '@/hooks/useHolidays';
import type { DeleteHolidayDialogProps } from '@/types/holiday';

/** Remover folga ou feriado da cidade: sempre com confirmação e o botão vermelho (padrão de 02/12/2026). */
export function DeleteHolidayDialog(props: DeleteHolidayDialogProps) {
  const { open, onOpenChange, holiday } = props;
  const deleteHoliday = useDeleteHoliday();

  const handleDelete = async () => {
    if (!holiday) return;
    await deleteHoliday.mutateAsync(holiday.id);
    onOpenChange(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover {holiday?.name}?</AlertDialogTitle>
          <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            className={buttonVariants({ variant: 'destructive' })}
            disabled={deleteHoliday.isPending}
          >
            {deleteHoliday.isPending ? 'Removendo...' : 'Remover'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
