import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CONFIGURACAO_MINIMA_KEY } from '@/hooks/useConfiguracaoMinima';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { employeeService } from '@/services/employeeService';
import { painelDaContaService } from '@/services/painelDaContaService';

/** Painel da conta (US-0068): só roda com a conta pronta e para quem tem `configuracao:editar`. */
export const PAINEL_DA_CONTA_KEY = 'painel-da-conta';
const ULTIMAS_ALTERACOES = 6;

export function usePainelDaConta(habilitado: boolean) {
  const { employee, can } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [PAINEL_DA_CONTA_KEY, 'painel', tenantId],
    queryFn: () => painelDaContaService.buscarPainel(tenantId!),
    enabled: habilitado && !!tenantId && can('configuracao:editar'),
    staleTime: 60_000,
  });
}

/** Primeira linha do painel: o banco recusa quem não é o super-admin, e a consulta nem sai. */
export function useContaDoSuperAdmin(habilitado: boolean) {
  const { employee } = useAuth();
  const { souSuperAdmin } = useSuperAdmin();
  const tenantId = employee?.tenant_id;
  const query = useQuery({
    queryKey: [PAINEL_DA_CONTA_KEY, 'super-admin', tenantId],
    queryFn: () => painelDaContaService.buscarContaDoSuperAdmin(tenantId!),
    enabled: habilitado && !!tenantId && souSuperAdmin,
    staleTime: 60_000,
  });
  return { ...query, souSuperAdmin };
}

export function useUltimasAlteracoes() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [PAINEL_DA_CONTA_KEY, 'alteracoes', tenantId],
    queryFn: () => painelDaContaService.ultimasAlteracoes(tenantId!, ULTIMAS_ALTERACOES),
    enabled: !!tenantId,
    staleTime: 60_000,
  });
}

function useAoMudarAcesso() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: [PAINEL_DA_CONTA_KEY] });
    queryClient.invalidateQueries({ queryKey: ['employees'] });
    queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_MINIMA_KEY] });
  };
}

function mensagemDe(error: unknown): string | undefined {
  return (error as { message?: string })?.message;
}

/** Desativar = o bloqueio que já existe em Pessoas (`employees.status = 'bloqueado'`). */
export function useDesativarAcesso() {
  const { toast } = useToast();
  const aoMudar = useAoMudarAcesso();
  return useMutation({
    mutationFn: (employeeId: string) => employeeService.block(employeeId),
    onSuccess: () => {
      aoMudar();
      toast({ title: 'Acesso desativado' });
    },
    onError: (error: unknown) => {
      toast({ title: 'Não foi possível desativar', description: mensagemDe(error), variant: 'destructive' });
    },
  });
}

export function useReenviarConvite() {
  const { toast } = useToast();
  const aoMudar = useAoMudarAcesso();
  return useMutation({
    mutationFn: (employeeId: string) => employeeService.resendInvite(employeeId, `${window.location.origin}/login`),
    onSuccess: () => {
      aoMudar();
      toast({ title: 'Convite reenviado' });
    },
    onError: (error: unknown) => {
      toast({ title: 'Não foi possível reenviar', description: mensagemDe(error), variant: 'destructive' });
    },
  });
}
