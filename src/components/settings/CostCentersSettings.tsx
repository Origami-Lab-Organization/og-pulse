import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useCostCenters, useCreateCostCenter, useSetCostCenterActive, useUpdateCostCenter, useUsoDosCentros } from '@/hooks/useCostCenters';
import type { CostCenter, CostCenterFormData, CostCenterRowProps, UsoDoCentro } from '@/types/costCenter';
import type { ConteudoDosCentrosProps } from '@/types/configuracaoTelas';
import { CostCenterFilter } from '@/types/costCenter';
import { CostCenterFormDialog } from './CostCenterFormDialog';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { BarraDaLista } from '@/components/layout/BarraDaLista';

/**
 * Centros de custo (PUL-217, US-0069). Todo membro do tenant lê; só quem tem
 * `configuracao:editar` cria, edita e inativa (a RLS é quem garante; a tela só esconde as ações).
 * Não existe excluir: inativar preserva o histórico.
 */

const EDIT_CAPABILITY = 'configuracao:editar';

function textoDoUso(uso: UsoDoCentro | undefined): string {
  if (!uso) return '';
  const partes = [
    [uso.servicos, 'serviço', 'serviços'],
    [uso.projetos, 'projeto', 'projetos'],
    [uso.atividades, 'atividade', 'atividades'],
  ] as const;
  const usados = partes.filter(([n]) => n > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  return usados.length ? usados.join(' · ') : 'Sem uso';
}

function CostCenterRow(props: CostCenterRowProps) {
  const { costCenter, uso, canEdit, onEdit, onToggleActive } = props;
  return (
    <TableRow>
      <TableCell className={costCenter.is_active ? 'font-medium' : 'font-medium text-muted-foreground'}>
        {costCenter.name}
      </TableCell>
      <TableCell className="text-muted-foreground">{costCenter.description}</TableCell>
      <TableCell className="text-[13px] text-muted-foreground">{textoDoUso(uso)}</TableCell>
      <TableCell>
        <Switch
          checked={costCenter.is_active}
          disabled={!canEdit}
          onCheckedChange={() => onToggleActive(costCenter)}
          aria-label={`${costCenter.name} ativo`}
        />
      </TableCell>
      <TableCell className="text-right">
        {canEdit && (
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ${costCenter.name}`} onClick={() => onEdit(costCenter)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

function ConteudoDosCentros(props: ConteudoDosCentrosProps) {
  const { isLoading, isError, onRetry, visible, usos, canEdit, onEdit, onToggleActive } = props;
  if (isLoading) {
    return (
      <div className="space-y-2 p-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-destructive">
        <p>Não foi possível carregar os centros de custo.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  return (
    <Table aria-label="Centros de custo">
      <TableHeader>
        <TableRow>
          <TableHead className="w-64">Centro</TableHead>
          <TableHead>Descrição</TableHead>
          <TableHead className="w-56">Em uso</TableHead>
          <TableHead className="w-20">Ativo</TableHead>
          <TableHead className="w-16" aria-label="Ações" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.length === 0 && <LinhaVazia colunas={5} texto="Nenhum centro de custo" />}
        {visible.map((costCenter) => (
          <CostCenterRow key={costCenter.id} costCenter={costCenter} uso={usos[costCenter.id]} canEdit={canEdit} onEdit={onEdit} onToggleActive={onToggleActive} />
        ))}
      </TableBody>
    </Table>
  );
}

export function CostCentersSettings() {
  const { can } = useAuth();
  const canEdit = can(EDIT_CAPABILITY);
  const { data: costCenters = [], isLoading, isError, refetch } = useCostCenters();
  const createMutation = useCreateCostCenter();
  const updateMutation = useUpdateCostCenter();
  const setActiveMutation = useSetCostCenterActive();

  const [filter, setFilter] = useState<CostCenterFilter>(CostCenterFilter.ACTIVE);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<CostCenter | null>(null);

  const visible = useMemo(
    () => (filter === CostCenterFilter.ALL ? costCenters : costCenters.filter((c) => c.is_active)),
    [costCenters, filter],
  );
  const inactiveCount = costCenters.length - costCenters.filter((c) => c.is_active).length;
  const { data: usos = {} } = useUsoDosCentros(costCenters.map((c) => c.id));

  const openCreate = () => {
    setSelected(null);
    setFormOpen(true);
  };
  const openEdit = (costCenter: CostCenter) => {
    setSelected(costCenter);
    setFormOpen(true);
  };
  const submit = (data: CostCenterFormData) => {
    const close = () => setFormOpen(false);
    if (selected) updateMutation.mutate({ ...data, id: selected.id }, { onSuccess: close });
    else createMutation.mutate(data, { onSuccess: close });
  };
  const toggleActive = (costCenter: CostCenter) =>
    setActiveMutation.mutate({ id: costCenter.id, isActive: !costCenter.is_active });

  return (
    <>
      {canEdit && <BotaoNovo rotulo="Novo centro de custo" onClick={openCreate} />}
      {inactiveCount > 0 && (
        <BarraDaLista className="mb-3" comAcoesDaPagina>
          <div className="flex h-9 items-center gap-2">
            <Switch
              id="cost-centers-show-inactive"
              checked={filter === CostCenterFilter.ALL}
              onCheckedChange={(checked) => setFilter(checked ? CostCenterFilter.ALL : CostCenterFilter.ACTIVE)}
            />
            <Label htmlFor="cost-centers-show-inactive" className="text-sm text-muted-foreground">
              Inativos ({inactiveCount})
            </Label>
          </div>
        </BarraDaLista>
      )}

      {/* Sem a barra dos inativos, a primeira linha é o cabeçalho do cartão: as ações vão para lá. */}
      <CartaoDeConfiguracao
        titulo="Centros de custo"
        extra={<span className="font-mono text-xs text-muted-foreground">{visible.length}</span>}
        semRecuo
        comAcoesDaPagina
      >
        <ConteudoDosCentros
          isLoading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          visible={visible}
          usos={usos}
          canEdit={canEdit}
          onEdit={openEdit}
          onToggleActive={toggleActive}
        />
      </CartaoDeConfiguracao>

      <CostCenterFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        costCenter={selected}
        existing={costCenters}
        onSubmit={submit}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
      />
    </>
  );
}
