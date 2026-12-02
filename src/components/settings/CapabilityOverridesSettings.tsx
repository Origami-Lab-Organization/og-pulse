/**
 * Exceções de acesso por pessoa (PUL-210, ADR-0027).
 *
 * `has_capability` resolve override antes de papel, então esta tela muda acesso de verdade
 * — no banco, não só na exibição. Ela existe sobretudo para tornar a exceção VISÍVEL: o
 * ADR-0027 é explícito de que exceção invisível é o defeito de `is_gerente` com outro nome.
 *
 * O agrupamento é por capacidade, não por pessoa, para responder à pergunta que o ADR manda
 * vigiar: a mesma exceção repetida em várias pessoas significa que falta um perfil.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import type { ConteudoDasExcecoesProps } from '@/types/configuracaoTelas';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import {
  useCapabilities,
  useCapabilityGroups,
  useCapabilityOverrides,
  useDeleteOverride,
  useOverrideGroups,
  usePeopleWithRole,
  useRoleCapabilities,
  useSaveOverride,
  useTenantRoles,
} from '@/hooks/useAccessProfiles';
import { OVERRIDE_CROWD_THRESHOLD, type OverrideWithPerson } from '@/types/accessProfile';
import { CapabilityOverrideDialog } from './CapabilityOverrideDialog';

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** `valid_until` é data sem hora: formata sem passar por fuso, para não virar o dia anterior. */
function formatarPrazo(data: string | null): string {
  if (!data) return '—';
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

function ConteudoDasExcecoes(props: ConteudoDasExcecoesProps) {
  const { isLoading, isError, onRetry, linhas, actorNames, onRemover } = props;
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
        <p>Não foi possível carregar as exceções.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Tentar de novo
        </Button>
      </div>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Pessoa</TableHead>
          <TableHead>Capacidade</TableHead>
          <TableHead className="w-40">Efeito</TableHead>
          <TableHead>Motivo</TableHead>
          <TableHead className="w-28">Até</TableHead>
          <TableHead className="w-40">Desde</TableHead>
          <TableHead className="w-16" aria-label="Ações" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {linhas.length === 0 && <LinhaVazia colunas={7} texto="Nenhuma exceção" />}
        {linhas.map(({ grupo, o }) => (
          <TableRow key={`${o.user_id}-${o.capability}`}>
            <TableCell>
              <p className="font-medium">{o.nome}</p>
              <p className="text-xs text-muted-foreground">{o.roleName ?? 'Sem perfil'}</p>
            </TableCell>
            <TableCell>
              <p>{grupo.label}</p>
              {grupo.is_sensitive && <p className="text-xs text-destructive">Dado sensível</p>}
            </TableCell>
            <TableCell>
              <div className="flex flex-wrap gap-1">
                <Badge
                  variant="outline"
                  className={o.enabled ? 'border-transparent bg-success-subtle text-success-emphasis' : 'text-muted-foreground'}
                >
                  {o.enabled ? 'Concede' : 'Retira'}
                </Badge>
                {o.enabled === o.grantedByRole && <Badge variant="secondary">Redundante</Badge>}
              </div>
            </TableCell>
            <TableCell className={o.reason?.trim() ? '' : 'text-muted-foreground'}>{o.reason?.trim() || '—'}</TableCell>
            <TableCell className={o.valid_until ? 'tabular-nums' : 'text-muted-foreground'}>
              {formatarPrazo(o.valid_until)}
            </TableCell>
            <TableCell className="text-sm">
              <p className="tabular-nums">{formatWhen(o.updated_at)}</p>
              {o.updated_by && <p className="text-xs text-muted-foreground">{actorNames.get(o.updated_by) ?? '—'}</p>}
            </TableCell>
            <TableCell className="text-right">
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remover exceção de ${o.nome}`} onClick={() => onRemover(o)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function CapabilityOverridesSettings() {
  const { user } = useAuth();
  const { superAdminId } = useSuperAdmin();
  const capabilitiesQuery = useCapabilities();
  const rolesQuery = useTenantRoles();
  const cellsQuery = useRoleCapabilities();
  const peopleQuery = usePeopleWithRole();
  const overridesQuery = useCapabilityOverrides();

  const capabilities = capabilitiesQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const people = peopleQuery.data ?? [];
  const overrides = overridesQuery.data ?? [];

  const capabilityGroups = useCapabilityGroups(capabilities);
  const groups = useOverrideGroups(overrides, capabilities);

  const roleGrants = useMemo(
    () =>
      new Set(
        (cellsQuery.data ?? [])
          .filter((c) => c.enabled)
          .map((c) => `${c.role_id}::${c.capability}`),
      ),
    [cellsQuery.data],
  );

  const actorNames = useMemo(
    () => new Map((peopleQuery.data ?? []).map((p) => [p.userId, p.nome])),
    [peopleQuery.data],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<OverrideWithPerson | null>(null);

  const saveOverride = useSaveOverride();
  const deleteOverride = useDeleteOverride();

  const isLoading =
    capabilitiesQuery.isLoading ||
    rolesQuery.isLoading ||
    cellsQuery.isLoading ||
    peopleQuery.isLoading ||
    overridesQuery.isLoading;
  const isError =
    capabilitiesQuery.isError ||
    rolesQuery.isError ||
    cellsQuery.isError ||
    peopleQuery.isError ||
    overridesQuery.isError;

  const crowded = groups.filter((g) => g.overrides.length >= OVERRIDE_CROWD_THRESHOLD);

  const linhas = groups.flatMap((g) => g.overrides.map((o) => ({ grupo: g, o })));
  const recarregar = () => {
    capabilitiesQuery.refetch();
    rolesQuery.refetch();
    cellsQuery.refetch();
    peopleQuery.refetch();
    overridesQuery.refetch();
  };

  return (
    <div className="space-y-4">
      <BotaoNovo rotulo="Nova exceção" onClick={() => setDialogOpen(true)} disabled={isLoading || isError} />

      {crowded.length > 0 && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Provavelmente falta um perfil</AlertTitle>
          <AlertDescription>
            {crowded.map((g) => `${g.label} (${g.overrides.length} pessoas)`).join(', ')}
          </AlertDescription>
        </Alert>
      )}

      <CartaoDeConfiguracao
        titulo="Exceções de acesso"
        extra={<span className="font-mono text-xs text-muted-foreground">{linhas.length}</span>}
        semRecuo
        comAcoesDaPagina
      >
        <ConteudoDasExcecoes
          isLoading={isLoading}
          isError={isError}
          onRetry={recarregar}
          linhas={linhas}
          actorNames={actorNames}
          onRemover={setPendingRemoval}
        />
      </CartaoDeConfiguracao>

      <CapabilityOverrideDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        people={people}
        roles={roles}
        capabilityGroups={capabilityGroups}
        roleGrants={roleGrants}
        currentUserId={user?.id ?? null}
        superAdminId={superAdminId}
        saving={saveOverride.isPending}
        onSave={(input) =>
          saveOverride.mutate(input, {
            onSuccess: () => setDialogOpen(false),
          })
        }
      />

      <AlertDialog open={!!pendingRemoval} onOpenChange={(open) => !open && setPendingRemoval(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover a exceção?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemoval
                ? `${pendingRemoval.nome} volta a seguir o perfil ${pendingRemoval.roleName ?? 'que tiver'}. Remover não é o mesmo que revogar: a decisão volta a ser do perfil.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOverride.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!pendingRemoval) return;
                deleteOverride.mutate(
                  { userId: pendingRemoval.user_id, capability: pendingRemoval.capability },
                  { onSuccess: () => setPendingRemoval(null) },
                );
              }}
              disabled={deleteOverride.isPending}
            >
              {deleteOverride.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
