import { useState } from 'react';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import {
  useActivityTypes,
  useCreateActivityType,
  useUpdateActivityType,
  useDeleteActivityType,
  useToggleActivityTypeStatus,
} from '@/hooks/useActivityTypes';
import { ehAtividadePadrao, separarAtividades } from '@/lib/atividadesInternas';
import type { ActivityType, CreateActivityTypeInput } from '@/types/atividadeInterna';
import { ActivityTypeFormDialog } from './ActivityTypeFormDialog';
import { DeleteActivityTypeDialog } from './DeleteActivityTypeDialog';
import { TabelaDeAtividades } from './TabelaDeAtividades';
import { supabase } from '@/integrations/supabase/client';

async function pessoasQueLancam(at: ActivityType): Promise<string[]> {
  if (at.applies_to_all) return [];
  const { data } = await supabase.from('activity_type_employees').select('employee_id').eq('activity_type_id', at.id);
  return data?.map((r) => r.employee_id) ?? [];
}

const contador = (n: number) => <span className="font-mono text-xs text-muted-foreground">{n}</span>;

/**
 * Atividades internas em dois cartões (US-0079): as 5 padrão do Pulse em cima (ligar, centro de
 * custo e quem lança; nome fixo, sem excluir) e as da empresa embaixo (criar, editar, excluir).
 * O "+ Nova atividade" cria uma da empresa, e por isso fica no cabeçalho do cartão "Da empresa":
 * é o único encaixe das ações da tela (`comAcoesDaPagina` só nele).
 */
export function ActivityTypesSettings() {
  const { data: activityTypes = [], isLoading } = useActivityTypes();
  const createMutation = useCreateActivityType();
  const updateMutation = useUpdateActivityType();
  const deleteMutation = useDeleteActivityType();
  const toggleStatusMutation = useToggleActivityTypeStatus();
  const { padrao, daEmpresa } = separarAtividades(activityTypes);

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
    setExistingEmployeeIds(await pessoasQueLancam(at));
    setFormOpen(true);
  };

  const handleDelete = (at: ActivityType) => {
    setSelected(at);
    setDeleteOpen(true);
  };

  const handleToggle = (at: ActivityType, ativa: boolean) => toggleStatusMutation.mutate({ id: at.id, is_active: ativa });

  const handleFormSubmit = (data: CreateActivityTypeInput) => {
    const fechar = { onSuccess: () => setFormOpen(false) };
    if (selected) updateMutation.mutate({ ...data, id: selected.id, padrao: ehAtividadePadrao(selected) }, fechar);
    else createMutation.mutate(data, fechar);
  };

  const handleConfirmDelete = () => {
    if (!selected) return;
    deleteMutation.mutate(selected.id, { onSuccess: () => { setDeleteOpen(false); setSelected(null); } });
  };

  const acoes = { carregando: isLoading, onEditar: handleEdit, onExcluir: handleDelete, onLigar: handleToggle };

  return (
    <>
      <BotaoNovo rotulo="Nova atividade" onClick={handleCreate} />
      <div className="space-y-4">
        <CartaoDeConfiguracao titulo="Padrão do Pulse" extra={contador(padrao.length)} semRecuo>
          <TabelaDeAtividades atividades={padrao} vazio="Nenhuma atividade padrão" {...acoes} />
        </CartaoDeConfiguracao>
        <CartaoDeConfiguracao titulo="Da empresa" extra={contador(daEmpresa.length)} semRecuo comAcoesDaPagina>
          <TabelaDeAtividades atividades={daEmpresa} vazio="Nenhuma atividade da empresa" {...acoes} />
        </CartaoDeConfiguracao>
      </div>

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
