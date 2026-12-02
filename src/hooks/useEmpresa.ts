import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CONFIGURACAO_MINIMA_KEY } from '@/hooks/useConfiguracaoMinima';
import { empresaService } from '@/services/empresaService';
import type { DadosDaEmpresa } from '@/types/empresa';

export const EMPRESA_KEY = 'empresa-da-conta';
export const MEU_CADASTRO_KEY = 'meu-cadastro-no-time';

function mensagem(error: unknown): string | undefined {
  return (error as { message?: string })?.message;
}

export function useEmpresa() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [EMPRESA_KEY, tenantId],
    queryFn: () => empresaService.buscar(tenantId!),
    enabled: !!tenantId,
  });
}

function useAoMudarEmpresa() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: [EMPRESA_KEY] });
    queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_MINIMA_KEY] });
    queryClient.invalidateQueries({ queryKey: ['tenant-name'] });
  };
}

export function useSalvarEmpresa() {
  const { employee } = useAuth();
  const { toast } = useToast();
  const aoMudar = useAoMudarEmpresa();
  return useMutation({
    mutationFn: (dados: DadosDaEmpresa) => empresaService.salvar(employee!.tenant_id, dados),
    onSuccess: () => {
      aoMudar();
      toast({ title: 'Empresa salva' });
    },
    onError: (error) => toast({ title: 'Não foi possível salvar', description: mensagem(error), variant: 'destructive' }),
  });
}

export function useLogoDaEmpresa() {
  const { employee } = useAuth();
  const { toast } = useToast();
  const aoMudar = useAoMudarEmpresa();
  const enviar = useMutation({
    mutationFn: (arquivo: File) => empresaService.enviarLogo(employee!.tenant_id, arquivo),
    onSuccess: aoMudar,
    onError: (error) => toast({ title: 'Não foi possível enviar o logo', description: mensagem(error), variant: 'destructive' }),
  });
  const remover = useMutation({
    mutationFn: () => empresaService.removerLogo(employee!.tenant_id),
    onSuccess: aoMudar,
    onError: (error) => toast({ title: 'Não foi possível remover o logo', description: mensagem(error), variant: 'destructive' }),
  });
  return { enviar, remover };
}

export function useMeuCadastroNoTime(habilitado: boolean) {
  const { employee, user } = useAuth();
  return useQuery({
    queryKey: [MEU_CADASTRO_KEY, employee?.tenant_id, user?.id],
    queryFn: () => empresaService.buscarMeuCadastro(employee!.tenant_id, user!.id),
    enabled: habilitado && !!employee?.tenant_id && !!user?.id,
  });
}
