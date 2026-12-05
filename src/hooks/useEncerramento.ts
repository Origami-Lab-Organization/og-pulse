import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { useCatalogoDosProjetos } from '@/hooks/useCatalogoDosProjetos';
import { usePrazoDaRenovacao } from '@/hooks/useRegrasDeRenovacao';
import { entraNaRenovacao, entraNoEncerramentoComRenovacao, oQueFaltaParaConcluir } from '@/lib/encerramento';
import { acquireGraphTokenForScopes } from '@/integrations/microsoft/msalClient';
import { FILES_SCOPES, uploadDriveFile } from '@/services/microsoftGraphService';
import { buscarEncerramentos, encerramentoService } from '@/services/encerramentoService';
import { projectDriveService } from '@/services/projectDriveService';
import { PROJECT_FILE_MAX_SIZE_BYTES, projectFileService } from '@/services/projectFileService';
import {
  DecisaoDeRenovacao,
  OrigemDoArquivo,
  type EncerramentoDoProjeto,
  type EnvioDeEntregavel,
  type ProjetoNoEncerramento,
  type RegistroDeEntregavel,
} from '@/types/encerramento';

/** Encerramento do projeto (US-0043): leitura da decisão e dos entregáveis, e as ações do GP e do admin. */

const SEM_ENCERRAMENTO: EncerramentoDoProjeto = { decisao: null, entregaveis: [] };

const chaveDoProjeto = (projectId: string) => ['encerramento', projectId] as const;
const CHAVE_DO_PORTFOLIO = ['encerramentos'] as const;

export function useEncerramentoDoProjeto(projectId: string) {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: chaveDoProjeto(projectId),
    enabled: Boolean(projectId && tenantId),
    queryFn: async () => (await buscarEncerramentos(tenantId as string, [projectId])).get(projectId) ?? SEM_ENCERRAMENTO,
  });
}

/** Decisões e entregáveis do tenant, para o sino dos cards do quadro. */
export function useEncerramentosDoPortfolio() {
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  return useQuery({
    queryKey: [...CHAVE_DO_PORTFOLIO, tenantId],
    enabled: Boolean(tenantId),
    queryFn: () => buscarEncerramentos(tenantId as string),
  });
}

/** Mutação do encerramento: relê o projeto, o quadro e o encerramento; erro pela frase do banco. */
function useAcaoDoEncerramento<T>(projectId: string, acao: (entrada: T) => Promise<unknown>, sucesso: string, falha: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: acao,
    onSuccess: () => {
      [chaveDoProjeto(projectId), CHAVE_DO_PORTFOLIO, ['project', projectId], ['portfolio-projects'], ['projects']].forEach((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      );
      toast({ title: sucesso });
    },
    onError: (erro: unknown) => {
      toast({ title: falha, description: mensagemParaUsuario(erro), variant: 'destructive' });
    },
  });
}

export const useDecidirRenovacao = (projectId: string) =>
  useAcaoDoEncerramento<DecisaoDeRenovacao>(
    projectId,
    (decisao) => encerramentoService.decidir(projectId, decisao),
    'Decisão de renovação registrada.',
    'Não foi possível registrar a decisão',
  );

export const useDesfazerDecisao = (projectId: string) =>
  useAcaoDoEncerramento<void>(projectId, () => encerramentoService.desfazerDecisao(projectId), 'Decisão desfeita.', 'Não foi possível desfazer');

export const useConfirmarResultados = (projectId: string) =>
  useAcaoDoEncerramento<void>(
    projectId,
    () => encerramentoService.confirmarResultados(projectId),
    'Resultados confirmados.',
    'Não foi possível confirmar',
  );

export const useConcluirProjeto = (projectId: string) =>
  useAcaoDoEncerramento<string>(projectId, (data) => encerramentoService.concluir(projectId, data), 'Projeto concluído.', 'Não foi possível concluir');

export const useReabrirProjeto = (projectId: string) =>
  useAcaoDoEncerramento<void>(projectId, () => encerramentoService.reabrir(projectId), 'Projeto reaberto.', 'Não foi possível reabrir');

/**
 * Envia o arquivo para a pasta do projeto — o OneDrive quando vinculado, senão os arquivos do Pulse
 * (ADR-0019) — e registra qual arquivo é o entregável. No OneDrive, mesmo nome não substitui o
 * anterior (cenário 9).
 */
async function enviarParaAPasta(projectId: string, tenantId: string, uploadedBy: string | null, envio: EnvioDeEntregavel): Promise<RegistroDeEntregavel> {
  const base = { projectId, tipo: envio.tipo, nome: envio.arquivo.name };
  const pasta = await projectDriveService.get(projectId);
  if (pasta) {
    const token = await acquireGraphTokenForScopes(FILES_SCOPES);
    const item = await uploadDriveFile(token, pasta.driveId, pasta.rootItemId, envio.arquivo, envio.arquivo.name, true);
    return { ...base, nome: item.name, origem: OrigemDoArquivo.ONEDRIVE, driveId: item.driveId, itemId: item.id, url: item.webUrl };
  }
  if (envio.arquivo.size > PROJECT_FILE_MAX_SIZE_BYTES) {
    throw new Error('O arquivo passa de 10 MB, o limite dos arquivos do Pulse.');
  }
  const projectFileId = await projectFileService.upload({
    file: envio.arquivo,
    fileName: envio.arquivo.name,
    projectId,
    tenantId,
    folderId: null,
    uploadedBy,
  });
  return { ...base, origem: OrigemDoArquivo.PULSE, projectFileId };
}

export function useEnviarEntregavel(projectId: string) {
  const { employee } = useAuth();
  const queryClient = useQueryClient();
  const enviar = async (envio: EnvioDeEntregavel) => {
    const registro = await enviarParaAPasta(projectId, employee?.tenant_id ?? '', employee?.id ?? null, envio);
    await encerramentoService.registrarArquivo(registro);
    queryClient.invalidateQueries({ queryKey: ['project-files', projectId] });
  };
  return useAcaoDoEncerramento<EnvioDeEntregavel>(projectId, enviar, 'Arquivo enviado à pasta do projeto.', 'Não foi possível enviar o arquivo');
}

/**
 * O encerramento de um projeto como a página o usa: a linha do serviço pelo catálogo (US-0048), o
 * prazo da renovação pela regra (US-0098), se ele entra nos entregáveis (`entra`, só linha Projetos)
 * e na renovação, e o que falta para concluir.
 */
export function useSituacaoDoEncerramento(projeto: ProjetoNoEncerramento & { id: string; service_line: string | null }) {
  const { linhaEServico, carregando: carregandoCatalogo } = useCatalogoDosProjetos();
  const { prazoDe, carregando: carregandoPrazo } = usePrazoDaRenovacao();
  const { data: encerramento = SEM_ENCERRAMENTO, isLoading } = useEncerramentoDoProjeto(projeto.id);
  const portfolioDaLinha = linhaEServico(projeto.service_line)?.linha?.portfolio ?? null;
  const prazoDaRenovacao = prazoDe(projeto.service_line);
  // Sem o catálogo, todo projeto pareceria sem linha (e seguiria a linha Projetos): espera carregar.
  const pronto = !carregandoCatalogo && !carregandoPrazo;
  const entra = pronto && entraNoEncerramentoComRenovacao(projeto, portfolioDaLinha);
  return {
    portfolioDaLinha,
    prazoDaRenovacao,
    encerramento,
    isLoading: isLoading || !pronto,
    entra,
    entraNaRenovacao: pronto && entraNaRenovacao(projeto, prazoDaRenovacao),
    faltam: oQueFaltaParaConcluir(entra, encerramento.entregaveis),
  };
}
