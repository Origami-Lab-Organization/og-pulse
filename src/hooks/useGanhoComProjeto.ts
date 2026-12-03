import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { CHAVE_DOS_ORCAMENTOS, useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import {
  criarProjetoDoGanho,
  gestoresDeProjeto,
  informarCnpjDeFaturamento,
  parcelasDoGanho,
  registrarGanhoComProjeto,
} from '@/services/ganhoComProjetoService';
import type { EntradaDoGanhoComProjeto, EntradaDoProjetoDoGanho } from '@/types/ganhoComProjeto';

/** O Ganho que cria o projeto (US-0093): as leituras do diálogo e as duas gravações. */

export function useParcelasDoGanho(budgetId: string | null) {
  return useQuery({
    queryKey: ['parcelas-do-ganho', budgetId],
    queryFn: () => parcelasDoGanho(budgetId!),
    enabled: !!budgetId,
  });
}

export function useGestoresDeProjeto(ativo: boolean) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id ?? null;
  return useQuery({
    queryKey: ['gestores-de-projeto', tenantId],
    queryFn: () => gestoresDeProjeto(tenantId!),
    enabled: ativo && !!tenantId,
  });
}

const CHAVES_DO_GANHO = ['prospects', 'prospect', 'prospect-contacts', 'prospect-project', CHAVE_DOS_ORCAMENTOS, 'budgets', 'budget'];
const CHAVES_DO_PROJETO = ['projects', 'project', 'portfolio-projects', 'project-installments'];

function useInvalidar(chaves: string[]) {
  const qc = useQueryClient();
  return () => chaves.forEach((chave) => qc.invalidateQueries({ queryKey: [chave] }));
}

const avisarErro = (titulo: string) => (err: unknown) =>
  toast({ title: titulo, description: mensagemParaUsuario(err), variant: 'destructive' });

export function useRegistrarGanhoComProjeto() {
  const invalidar = useInvalidar([...CHAVES_DO_GANHO, ...CHAVES_DO_PROJETO]);
  return useMutation({
    mutationFn: (e: EntradaDoGanhoComProjeto) => registrarGanhoComProjeto(e),
    onSuccess: () => {
      invalidar();
      toast({ title: 'Ganho registrado e projeto criado' });
    },
    onError: avisarErro('Erro ao registrar o ganho'),
  });
}

export function useCriarProjetoDoGanho() {
  const invalidar = useInvalidar([...CHAVES_DO_GANHO, ...CHAVES_DO_PROJETO]);
  return useMutation({
    mutationFn: (e: EntradaDoProjetoDoGanho) => criarProjetoDoGanho(e),
    onSuccess: () => {
      invalidar();
      toast({ title: 'Projeto criado' });
    },
    onError: avisarErro('Erro ao criar o projeto'),
  });
}

export function useInformarCnpjDeFaturamento() {
  const invalidar = useInvalidar(CHAVES_DO_PROJETO);
  return useMutation({
    mutationFn: (v: { projectId: string; cnpj: string }) => informarCnpjDeFaturamento(v.projectId, v.cnpj),
    onSuccess: () => {
      invalidar();
      toast({ title: 'CNPJ de faturamento informado' });
    },
    onError: avisarErro('Erro ao informar o CNPJ'),
  });
}

/**
 * O caminho do "Criar projeto" de um Ganho sem projeto: com o orçamento Aceito, o projeto do Ganho
 * (quem edita a Prospecção); sem orçamento (Ganhos antigos), o diálogo antigo (quem edita projetos).
 */
export function useOrcamentoAceitoDoGanho(prospectId: string | null) {
  const { can } = useAuth();
  const { data = [] } = useOrcamentosDaOportunidade(prospectId);
  const aceito = data.find((o) => o.status === 'approved')?.id ?? null;
  return { aceito, podeCriar: aceito ? can('prospeccao:editar') : can('projeto:editar') };
}
