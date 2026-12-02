import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { hojeEmBrasilia } from '@/lib/configuracoes/horarioDeBrasilia';
import { percentual } from '@/lib/financeiro/impostos';
import { impostosService } from '@/services/impostosService';
import type { DasOriginal, LancamentoDoDas } from '@/types/impostos';

export const DAS_KEY = 'das-do-mes';
export const ALIQUOTA_KEY = 'aliquota-dos-orcamentos';

function mensagem(error: unknown): string | undefined {
  return (error as { message?: string })?.message;
}

/** Depois de mudar a alíquota: o Financeiro e as telas que leem a versão vigente. */
function useAoMudarAliquota() {
  const queryClient = useQueryClient();
  return () => {
    for (const chave of [ALIQUOTA_KEY, 'financial-settings', 'project-financials', 'project-health', 'financial-evolution', 'analytics']) {
      queryClient.invalidateQueries({ queryKey: [chave] });
    }
  };
}

export function useGuiasDoDas(ano: number) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [DAS_KEY, tenantId, ano],
    queryFn: () => impostosService.listar(tenantId!, ano),
    enabled: !!tenantId,
  });
}

export function useUltimosDas(quantos: number) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [DAS_KEY, tenantId, 'ultimos', quantos],
    queryFn: () => impostosService.ultimos(tenantId!, quantos),
    enabled: !!tenantId,
  });
}

export function usePrimeiroAnoDoDas() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [DAS_KEY, tenantId, 'primeiro-ano'],
    queryFn: () => impostosService.primeiroAno(tenantId!),
    enabled: !!tenantId,
  });
}

export function useAliquotaVigente() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [ALIQUOTA_KEY, tenantId],
    queryFn: () => impostosService.aliquotaVigente(tenantId!, hojeEmBrasilia()),
    enabled: !!tenantId,
  });
}

export function useDefinirAliquota() {
  const { employee } = useAuth();
  const { toast } = useToast();
  const aoMudar = useAoMudarAliquota();
  return useMutation({
    mutationFn: (aliquota: number) => impostosService.definirAliquota(employee!.tenant_id, aliquota, hojeEmBrasilia()),
    onSuccess: (_, aliquota) => {
      aoMudar();
      toast({ title: `Orçamentos passam a usar ${percentual(aliquota)}` });
    },
    onError: (error) => toast({ title: 'Não foi possível mudar a alíquota', description: mensagem(error), variant: 'destructive' }),
  });
}

interface SalvarDas {
  lancamento: LancamentoDoDas;
  arquivo: File | null;
  /** A linha que está sendo corrigida; nula lança um novo. */
  original: DasOriginal | null;
}

export function useSalvarDas() {
  const { employee } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const aoMudar = useAoMudarAliquota();
  return useMutation({
    mutationFn: async ({ lancamento, arquivo, original }: SalvarDas) => {
      const tenantId = employee!.tenant_id;
      const aliquota = await impostosService.salvar(tenantId, lancamento, arquivo, original);
      if (lancamento.usarNosOrcamentos) await impostosService.definirAliquota(tenantId, aliquota, hojeEmBrasilia());
      return aliquota;
    },
    onSuccess: (aliquota, { lancamento }) => {
      queryClient.invalidateQueries({ queryKey: [DAS_KEY] });
      if (lancamento.usarNosOrcamentos) aoMudar();
      toast({ title: 'DAS lançado', description: lancamento.usarNosOrcamentos ? `Orçamentos passam a usar ${percentual(aliquota)}.` : undefined });
    },
    onError: (error) => toast({ title: 'Não foi possível lançar o DAS', description: mensagem(error), variant: 'destructive' }),
  });
}

export function useAbrirPdfDoDas() {
  const { toast } = useToast();
  return async (caminho: string) => {
    // A janela abre no clique; o link assinado chega depois (senão o navegador bloqueia).
    const janela = window.open('', '_blank');
    try {
      const url = await impostosService.linkDoPdf(caminho);
      if (janela) {
        janela.opener = null;
        janela.location.href = url;
      }
    } catch (error) {
      janela?.close();
      toast({ title: 'Não foi possível abrir o PDF', description: mensagem(error), variant: 'destructive' });
    }
  };
}
