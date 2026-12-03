import { supabase } from '@/integrations/supabase/client';
import {
  DecisaoDeRenovacao,
  type DecisaoDoProjeto,
  type EncerramentoDoProjeto,
  type EntregavelFeito,
  type OrigemDoArquivo,
  type RegistroDeEntregavel,
  type TipoDeEntregavel,
} from '@/types/encerramento';

/**
 * Encerramento do projeto (US-0043): a decisão de renovação e os entregáveis. Toda escrita passa
 * pelas funções do banco (20261203110000 a 20261203112000), que conferem quem gere o projeto e o
 * tenant; a leitura é do tenant, como a do projeto.
 */

// Tabelas e funções de 20261203110000+, fora dos tipos gerados até rodar `supabase gen types`
// (TD-0015): o cliente é visto pelo contrato mínimo que este arquivo usa, sem `any`.
type Resposta = { data: unknown; error: unknown };
interface Consulta extends PromiseLike<Resposta> {
  eq(coluna: string, valor: string): Consulta;
  is(coluna: string, valor: null): Consulta;
  in(coluna: string, valores: string[]): Consulta;
}
interface ClienteSemTipos {
  from(tabela: string): { select(colunas: string): Consulta };
  rpc(funcao: string, args: Record<string, unknown>): PromiseLike<Resposta>;
}
const cliente = supabase as unknown as ClienteSemTipos;
const tabela = (nome: 'project_renovacoes' | 'project_entregaveis_encerramento') => cliente.from(nome);
const rpc = (nome: string, args: Record<string, unknown>) => cliente.rpc(nome, args);

interface DecisaoRow {
  project_id: string;
  decisao: string;
  prospect_id: string | null;
  decidida_em: string;
  decidida_por: string | null;
}

interface EntregavelRow {
  project_id: string;
  tipo: string;
  feito_em: string;
  feito_por: string | null;
  arquivo_nome: string | null;
  arquivo_origem: string | null;
  arquivo_url: string | null;
  project_file_id: string | null;
}

const COLUNAS_DA_DECISAO = 'project_id, decisao, prospect_id, decidida_em, decidida_por';
const COLUNAS_DO_ENTREGAVEL = 'project_id, tipo, feito_em, feito_por, arquivo_nome, arquivo_origem, arquivo_url, project_file_id';

const paraDecisao = (row: DecisaoRow): DecisaoDoProjeto => ({
  projectId: row.project_id,
  decisao: row.decisao as DecisaoDeRenovacao,
  prospectId: row.prospect_id,
  decididaEm: row.decidida_em,
  decididaPor: row.decidida_por,
});

const paraEntregavel = (row: EntregavelRow): EntregavelFeito => ({
  projectId: row.project_id,
  tipo: row.tipo as TipoDeEntregavel,
  feitoEm: row.feito_em,
  feitoPor: row.feito_por,
  arquivoNome: row.arquivo_nome,
  arquivoOrigem: row.arquivo_origem as OrigemDoArquivo | null,
  arquivoUrl: row.arquivo_url,
  projectFileId: row.project_file_id,
});

async function semErro<T>(promessa: PromiseLike<Resposta>): Promise<T> {
  const { data, error } = await promessa;
  if (error) throw error;
  return data as T;
}

/** Decisões valendo e entregáveis, por projeto. Sem `projectIds`, os do tenant inteiro (o quadro). */
export async function buscarEncerramentos(tenantId: string, projectIds?: string[]): Promise<Map<string, EncerramentoDoProjeto>> {
  let decisoes = tabela('project_renovacoes').select(COLUNAS_DA_DECISAO).eq('tenant_id', tenantId).is('desfeita_em', null);
  let entregaveis = tabela('project_entregaveis_encerramento').select(COLUNAS_DO_ENTREGAVEL).eq('tenant_id', tenantId);
  if (projectIds) {
    decisoes = decisoes.in('project_id', projectIds);
    entregaveis = entregaveis.in('project_id', projectIds);
  }
  const [linhasDeDecisao, linhasDeEntregavel] = await Promise.all([
    semErro<DecisaoRow[] | null>(decisoes),
    semErro<EntregavelRow[] | null>(entregaveis),
  ]);
  const porProjeto = new Map<string, EncerramentoDoProjeto>();
  const de = (id: string) => porProjeto.get(id) ?? porProjeto.set(id, { decisao: null, entregaveis: [] }).get(id)!;
  (linhasDeDecisao ?? []).forEach((row) => { de(row.project_id).decisao = paraDecisao(row); });
  (linhasDeEntregavel ?? []).forEach((row) => { de(row.project_id).entregaveis.push(paraEntregavel(row)); });
  return porProjeto;
}

export const encerramentoService = {
  /** Abre a Oportunidade de renovação ou confirma que encerra. Devolve a Oportunidade, se aberta. */
  async decidir(projectId: string, decisao: DecisaoDeRenovacao): Promise<string | null> {
    return semErro<string | null>(rpc('decidir_renovacao', { p_project_id: projectId, p_decisao: decisao }));
  },

  async desfazerDecisao(projectId: string): Promise<void> {
    await semErro(rpc('desfazer_decisao_de_renovacao', { p_project_id: projectId }));
  },

  async confirmarResultados(projectId: string): Promise<void> {
    await semErro(rpc('confirmar_resultados_do_projeto', { p_project_id: projectId }));
  },

  async registrarArquivo(registro: RegistroDeEntregavel): Promise<void> {
    await semErro(
      rpc('registrar_entregavel_de_arquivo', {
        p_project_id: registro.projectId,
        p_tipo: registro.tipo,
        p_nome: registro.nome,
        p_origem: registro.origem,
        p_project_file_id: registro.projectFileId ?? null,
        p_drive_id: registro.driveId ?? null,
        p_item_id: registro.itemId ?? null,
        p_url: registro.url ?? null,
      }),
    );
  },

  async concluir(projectId: string, data: string): Promise<void> {
    await semErro(rpc('concluir_projeto', { p_project_id: projectId, p_data: data }));
  },

  async reabrir(projectId: string): Promise<void> {
    await semErro(rpc('reabrir_projeto', { p_project_id: projectId }));
  },
};
