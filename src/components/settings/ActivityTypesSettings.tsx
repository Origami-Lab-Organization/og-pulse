import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pencil, Trash2 } from 'lucide-react';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import {
  useActivityTypes,
  useCreateActivityType,
  useUpdateActivityType,
  useDeleteActivityType,
  useToggleActivityTypeStatus,
  ActivityType,
  CreateActivityTypeInput,
} from '@/hooks/useActivityTypes';
import { ActivityTypeFormDialog } from './ActivityTypeFormDialog';
import { DeleteActivityTypeDialog } from './DeleteActivityTypeDialog';
import { supabase } from '@/integrations/supabase/client';

export function ActivityTypesSettings() {
  const { data: activityTypes = [], isLoading } = useActivityTypes();
  const createMutation = useCreateActivityType();
  const updateMutation = useUpdateActivityType();
  const deleteMutation = useDeleteActivityType();
  const toggleStatusMutation = useToggleActivityTypeStatus();

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<ActivityType | null>(null);
  const [existingEmployeeIds, setExistingEmployeeIds] = useState<string[]>([]);

  const handleCreate = () => {
    setSelected(null);
    setExistingEmployeeIds([]);
    setFormOpen(true);
  };

  const handleEdit = async (at: ActivityType) => {
    setSelected(at);
    if (!at.applies_to_all) {
      const { data } = await supabase
        .from('activity_type_employees')
        .select('employee_id')
        .eq('activity_type_id', at.id);
      setExistingEmployeeIds(data?.map(r => r.employee_id) ?? []);
    } else {
      setExistingEmployeeIds([]);
    }
    setFormOpen(true);
  };

  const handleDelete = (at: ActivityType) => {
    setSelected(at);
    setDeleteOpen(true);
  };

  const handleFormSubmit = (data: CreateActivityTypeInput) => {
    if (selected) {
      updateMutation.mutate({ ...data, id: selected.id }, { onSuccess: () => setFormOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setFormOpen(false) });
    }
  };

  const handleConfirmDelete = () => {
    if (selected) {
      deleteMutation.mutate(selected.id, { onSuccess: () => { setDeleteOpen(false); setSelected(null); } });
    }
  };

  return (
    <>
      <BotaoNovo rotulo="Nova atividade" onClick={handleCreate} />
      <CartaoDeConfiguracao
        titulo="Atividades internas"
        extra={<span className="font-mono text-xs text-muted-foreground">{activityTypes.length}</span>}
        semRecuo
        comAcoesDaPagina
      >
        {isLoading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Atividade</TableHead>
                {/* O centro de custo aparece na linha: é por ele que a hora é lida (PUL-219). */}
                <TableHead>Centro de custo</TableHead>
                <TableHead className="w-32">Quem lança</TableHead>
                <TableHead className="w-20">Ativa</TableHead>
                <TableHead className="w-24" aria-label="Ações" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {activityTypes.length === 0 && <LinhaVazia colunas={5} texto="Nenhuma atividade interna" />}
              {activityTypes.map((at) => (
                <TableRow key={at.id}>
                  <TableCell>
                    <p className={at.is_active ? 'font-medium' : 'font-medium text-muted-foreground'}>{at.name}</p>
                    {at.description && <p className="truncate text-xs text-muted-foreground">{at.description}</p>}
                  </TableCell>
                  <TableCell className={at.cost_center_name ? '' : 'text-muted-foreground'}>
                    {at.cost_center_name ?? 'Sem centro de custo'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={at.applies_to_all ? 'secondary' : 'outline'} className="font-medium">
                      {at.applies_to_all ? 'Todos' : `${at.employee_count} ${at.employee_count === 1 ? 'pessoa' : 'pessoas'}`}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={at.is_active}
                      onCheckedChange={(ativo) => toggleStatusMutation.mutate({ id: at.id, is_active: ativo })}
                      aria-label={`${at.name} ativa`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEdit(at)} aria-label={`Editar ${at.name}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDelete(at)} aria-label={`Excluir ${at.name}`}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CartaoDeConfiguracao>

      <ActivityTypeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        activityType={selected}
        existingEmployeeIds={existingEmployeeIds}
        onSubmit={handleFormSubmit}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
      />

      <DeleteActivityTypeDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        activityType={selected}
        onConfirm={handleConfirmDelete}
        isDeleting={deleteMutation.isPending}
      />
    </>
  );
}
