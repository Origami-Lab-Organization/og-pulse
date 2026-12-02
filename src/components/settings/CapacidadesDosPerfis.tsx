/**
 * Perfis de acesso › Capacidades — os papéis do tenant e o que cada um pode (ADR-0027).
 *
 * É aqui que "liberar custo para tal perfil" deixa de ser deploy e passa a ser um clique:
 * a mesma linha que o drawer grava é lida por `has_capability` nas policies.
 *
 * US-0069 (30/11/2026, protótipo aprovado pelo Victor): a tela volta a ser uma matriz
 * capacidade × perfil, agora com a primeira coluna fixa e as capacidades agrupadas por área.
 * A versão de cards → drawer (projete.app) foi trocada por ser difícil comparar perfis; o drawer
 * continua, aberto pelo nome do perfil, para nome, capacidades e remoção. Histórico: a primeira
 * matriz foi abandonada por obrigar rolagem nos dois eixos com 48 capacidades.
 *
 * US-0075: quem tem cada perfil e a troca saíram da gaveta para a aba Pessoas; o "N pessoas" do
 * cabeçalho leva para lá, já filtrado. As alterações da matriz moram na página, para não se
 * perderem na troca de aba.
 *
 * A tela não é a barreira. Toda alteração é conferida pelo banco — pela policy (só admin
 * do tenant) e pela invariante do último administrador (20260902170000). Onde a interface
 * desabilita, é para evitar erro previsível, não para proteger.
 */
import { useMemo, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { MatrizDePerfis } from './MatrizDePerfis';
import { alternar, capacidadesDoSuperAdmin, entradasPorPerfil, marcado } from '@/lib/configuracoes/matrizDePerfis';
import { hojeEmBrasilia } from '@/lib/configuracoes/horarioDeBrasilia';
import { linkDasPessoasDoPerfil } from '@/lib/configuracoes/pessoasDosPerfis';
import type { CapacidadesDosPerfisProps } from '@/types/configuracaoTelas';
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useCapabilities,
  useCapabilityGroups,
  useCreateTenantRole,
  useDeleteTenantRole,
  useCapabilityOverrides,
  usePeopleWithRole,
  useRoleCapabilities,
  useSaveRoleProfile,
  useTenantRoles,
} from '@/hooks/useAccessProfiles';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { useAuth } from '@/contexts/AuthContext';
import { PROFILE_ADMIN_CAPABILITY, type TenantRoleWithUsage } from '@/types/accessProfile';
import { AccessProfileDrawer } from './AccessProfileDrawer';

export function CapacidadesDosPerfis(props: CapacidadesDosPerfisProps) {
  const { alteracoes, onAlteracoes: setAlteracoes } = props;
  const {
    data: capabilities = [],
    isLoading: loadingCaps,
    isError: errorCaps,
    refetch: refetchCaps,
  } = useCapabilities();
  const {
    data: roles = [],
    isLoading: loadingRoles,
    isError: errorRoles,
    refetch: refetchRoles,
  } = useTenantRoles();
  const {
    data: cells = [],
    isLoading: loadingCells,
    isError: errorCells,
    refetch: refetchCells,
  } = useRoleCapabilities();
  const { data: people = [], isLoading: loadingPeople, isError: errorPeople, refetch: refetchPeople } = usePeopleWithRole();
  const { superAdminId, souSuperAdmin } = useSuperAdmin();
  const { can } = useAuth();
  const {
    data: excecoes = [],
    isLoading: loadingExcecoes,
    isError: errorExcecoes,
    refetch: refetchExcecoes,
  } = useCapabilityOverrides();
  const pessoaSuperAdmin = people.find((p) => p.userId === superAdminId);

  const groups = useCapabilityGroups(capabilities);
  const saveProfile = useSaveRoleProfile();
  const createRole = useCreateTenantRole();
  const deleteRole = useDeleteTenantRole();

  const [openRoleId, setOpenRoleId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [roleToDelete, setRoleToDelete] = useState<TenantRoleWithUsage | null>(null);
  const [salvandoMatriz, setSalvandoMatriz] = useState(false);

  /** Ausência de linha significa negado — só as habilitadas entram. */
  const enabledByRole = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const c of cells) {
      if (!c.enabled) continue;
      const set = map.get(c.role_id) ?? new Set<string>();
      set.add(c.capability);
      map.set(c.role_id, set);
    }
    return map;
  }, [cells]);

  // A coluna do super-admin depende do perfil dele e das exceções, que a RLS só deixa ler a quem
  // gere perfis (`pessoa:editar-papel`, 20260904240000). Sem ela as listas chegam vazias, sem erro,
  // e a coluna mentiria: fica escondida.
  const leQuemTemCadaPerfil = can(PROFILE_ADMIN_CAPABILITY);
  const superAdminNaMatriz = useMemo(() => {
    if (!superAdminId || !leQuemTemCadaPerfil) return null;
    const roleId = pessoaSuperAdmin?.roleId ?? '';
    // O perfil dele com as alterações ainda não salvas da matriz, como a coluna do perfil.
    const doPerfil = new Set(capabilities.filter((c) => marcado(enabledByRole, alteracoes, roleId, c.key)).map((c) => c.key));
    const dele = excecoes.filter((e) => e.user_id === superAdminId);
    return {
      rotulo: souSuperAdmin ? 'você' : (pessoaSuperAdmin?.nome ?? ''),
      foraDoAtalho: capacidadesDoSuperAdmin(doPerfil, dele, hojeEmBrasilia()),
    };
  }, [superAdminId, leQuemTemCadaPerfil, souSuperAdmin, pessoaSuperAdmin, capabilities, enabledByRole, alteracoes, excecoes]);

  const profileAdminRoleCount = useMemo(
    () => roles.filter((r) => enabledByRole.get(r.id)?.has(PROFILE_ADMIN_CAPABILITY)).length,
    [roles, enabledByRole],
  );

  const openRole = roles.find((r) => r.id === openRoleId) ?? null;
  const openRoleEnabled = useMemo(
    () => enabledByRole.get(openRoleId ?? '') ?? new Set<string>(),
    [enabledByRole, openRoleId],
  );

  // Pessoas e exceções decidem o que a coluna do super-admin marca: entram no carregamento e no erro
  // só quando a coluna existe — sem `pessoa:editar-papel` elas não alimentam nada.
  const isLoading = loadingCaps || loadingRoles || loadingCells || (leQuemTemCadaPerfil && (loadingPeople || loadingExcecoes));
  const isError = errorCaps || errorRoles || errorCells || (leQuemTemCadaPerfil && (errorPeople || errorExcecoes));

  /**
   * Erro precisa ser distinto de vazio. Sem isso, uma consulta recusada renderiza
   * "nenhum perfil cadastrado" — o que é falso, e levaria o admin a criar de novo perfis
   * que já existem.
   */
  const salvarMatriz = async () => {
    setSalvandoMatriz(true);
    const resultados = await Promise.allSettled(
      entradasPorPerfil(alteracoes).map(({ roleId, entries }) => {
        const role = roles.find((r) => r.id === roleId);
        return saveProfile.mutateAsync({ roleId, name: role?.name ?? '', nameChanged: false, entries });
      }),
    );
    // Perfil que o banco recusou continua com as alterações na tela; o que gravou sai.
    const perfis = entradasPorPerfil(alteracoes).map((e) => e.roleId);
    const recusados = new Set(perfis.filter((_, i) => resultados[i].status === 'rejected')); // harness-ok: estado do Promise.allSettled
    setAlteracoes((atual) => Object.fromEntries(Object.entries(atual).filter(([id]) => recusados.has(id))));
    setSalvandoMatriz(false);
  };

  const submitCreate = () => {
    const name = newName.trim();
    if (!name) return;
    createRole.mutate(name);
    setNewName('');
    setCreateOpen(false);
  };

  return (
    <>
      <BotaoNovo rotulo="Novo perfil" onClick={() => setCreateOpen(true)} disabled={isLoading || isError} />
      <BarraDeSalvar
        sujo={Object.keys(alteracoes).length > 0}
        salvando={salvandoMatriz}
        onSalvar={() => void salvarMatriz()}
        onDescartar={() => setAlteracoes({})}
      />
      <CartaoDeConfiguracao
        titulo="Capacidades por perfil"
        extra={<span className="font-mono text-xs text-muted-foreground">{roles.length} perfis</span>}
        semRecuo
      >
        {isLoading && (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        )}
        {isError && (
          <div role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-destructive">
            <p>Não foi possível carregar os perfis.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refetchCaps();
                void refetchRoles();
                void refetchCells();
                void refetchPeople();
                void refetchExcecoes();
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Tentar de novo
            </Button>
          </div>
        )}
        {!isLoading && !isError && roles.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum perfil</p>
        )}
        {!isLoading && !isError && roles.length > 0 && (
          <MatrizDePerfis
            roles={roles}
            groups={groups}
            gravado={enabledByRole}
            alteracoes={alteracoes}
            onAlternar={(roleId, capability) => setAlteracoes((atual) => alternar(enabledByRole, atual, roleId, capability))}
            onAbrirPerfil={setOpenRoleId}
            bloquearGaveta={Object.keys(alteracoes).length > 0}
            linkDasPessoas={linkDasPessoasDoPerfil}
            superAdmin={superAdminNaMatriz}
          />
        )}
      </CartaoDeConfiguracao>

      <AccessProfileDrawer
        role={openRole}
        groups={groups}
        enabledKeys={openRoleEnabled}
        profileAdminRoleCount={profileAdminRoleCount}
        saving={saveProfile.isPending}
        onClose={() => setOpenRoleId(null)}
        onSave={(input) => {
          if (!openRole) return;
          saveProfile.mutate({ roleId: openRole.id, ...input });
          setOpenRoleId(null);
        }}
        onDelete={() => {
          if (openRole) setRoleToDelete(openRole);
          setOpenRoleId(null);
        }}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo perfil</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="new-profile-name">Nome do perfil</Label>
            <Input
              id="new-profile-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
              placeholder="Diretor, Comercial, Financeiro…"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={submitCreate} disabled={!newName.trim() || createRole.isPending}>
              {createRole.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Criar perfil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!roleToDelete} onOpenChange={(open) => !open && setRoleToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover o perfil "{roleToDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              As capacidades configuradas para ele são descartadas. Se houver pessoas com este
              perfil, o banco recusa a remoção.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (roleToDelete) deleteRole.mutate(roleToDelete.id);
                setRoleToDelete(null);
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
