import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
import {
  useActivityTypes,
  useCreateActivityType,
  useUpdateActivityType,
  useDeleteActivityType,
  useToggleActivityTypeStatus,
} from '@/hooks/useActivityTypes';
import { ehAtividadePadrao, lerAbaDasAtividades, parametrosDaAbaDasAtividades, separarAtividades } from '@/lib/atividadesInternas';
import { AbaDasAtividades, type ActivityType, type CreateActivityTypeInput } from '@/types/atividadeInterna';
import { ActivityTypeFormDialog } from './ActivityTypeFormDialog';
import { DeleteActivityTypeDialog } from './DeleteActivityTypeDialog';
import { TabelaDeAtividades } from './TabelaDeAtividades';
import { supabase } from '@/integrations/supabase/client';

async function pessoasQueLancam(at: ActivityType): Promise<string[]> {
  if (at.applies_to_all) return [];
  const { data } = await supabase.from('activity_type_employees').select('employee_id').eq('activity_type_id', at.id);
  return data?.map((r) => r.employee_id) ?? [];
}

const ABAS = [
  { valor: AbaDasAtividades.PADRAO, rotulo: 'Padrão do Pulse' },
  { valor: AbaDasAtividades.DA_EMPRESA, rotulo: 'Da empresa' },
];

/** O sublinhado das abas de linha própria (o mesmo de Perfis de acesso e da página da empresa). */
const ABA =
  '-mb-px rounded-none border-b-2 border-transparent bg-transparent px-3 py-2.5 font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none';

/**
 * Atividades internas em duas abas (US-0079; abas por decisão do Victor, 02/12/2026), como Perfis
 * de acesso: "Padrão do Pulse" (as 5 do Pulse: ligar, centro de custo e quem lança; nome fixo, sem
 * excluir) e "Da empresa" (criar, editar, excluir). A aba mora na URL (`?aba=empresa`), para o
 * voltar do navegador respeitar. O "+ Nova atividade" fica à direita da linha das abas, nas duas;
 * criar leva à aba "Da empresa", onde a nova aparece. Cada aba é um cartão só com a tabela: a aba
 * já diz o que é.
 */
export function ActivityTypesSettings() {
  const { data: activityTypes = [], isLoading } = useActivityTypes();
  const createMutation = useCreateActivityType();
  const updateMutation = useUpdateActivityType();
  const deleteMutation = useDeleteActivityType();
  const toggleStatusMutation = useToggleActivityTypeStatus();
  const { padrao, daEmpresa } = separarAtividades(activityTypes);
  const [params, setParams] = useSearchParams();
  const aba = lerAbaDasAtividades(params);
  const irParaAba = (destino: AbaDasAtividades) => setParams(parametrosDaAbaDasAtividades(destino));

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
    else createMutation.mutate(data, { onSuccess: () => { setFormOpen(false); irParaAba(AbaDasAtividades.DA_EMPRESA); } });
  };

  const handleConfirmDelete = () => {
    if (!selected) return;
    deleteMutation.mutate(selected.id, { onSuccess: () => { setDeleteOpen(false); setSelected(null); } });
  };

  const acoes = { carregando: isLoading, onEditar: handleEdit, onExcluir: handleDelete, onLigar: handleToggle };

  return (
    <>
      <BotaoNovo rotulo="Nova atividade" onClick={handleCreate} />
      <Tabs value={aba} onValueChange={(v) => irParaAba(v as AbaDasAtividades)}>
        {/* A linha das abas leva, à direita, o "+ Nova atividade", visível nas duas. */}
        <div className="flex flex-wrap items-end gap-x-2 border-b">
          <TabsList aria-label="Atividades internas" className="flex h-auto flex-wrap justify-start gap-1 rounded-none bg-transparent p-0">
            {ABAS.map((a) => (
              <TabsTrigger key={a.valor} value={a.valor} className={ABA}>
                {a.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
          <EncaixeDasAcoes className="ml-auto py-1.5" />
        </div>
        <TabsContent value={AbaDasAtividades.PADRAO} className="mt-4">
          <Card className="min-w-0 overflow-hidden">
            <TabelaDeAtividades atividades={padrao} vazio="Nenhuma atividade padrão" {...acoes} />
          </Card>
        </TabsContent>
        <TabsContent value={AbaDasAtividades.DA_EMPRESA} className="mt-4">
          <Card className="min-w-0 overflow-hidden">
            <TabelaDeAtividades atividades={daEmpresa} vazio="Nenhuma atividade da empresa" {...acoes} />
          </Card>
        </TabsContent>
      </Tabs>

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
