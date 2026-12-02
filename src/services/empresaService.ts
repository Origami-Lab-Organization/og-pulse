import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { EMPRESA_VAZIA, nomeDeExibicao } from '@/lib/configuracoes/empresa';
import { formatCNPJ, unformatCNPJ } from '@/lib/masks';
import type { DadosDaEmpresa, MeuCadastroNoTime } from '@/types/empresa';

/**
 * Dados da empresa da conta e o cadastro de quem está na tela (US-0066, parte 2).
 *
 * `db` sem o genérico do schema: as colunas novas de `tenants` ainda não estão nos tipos gerados.
 */
const db = supabase as unknown as SupabaseClient;

const COLUNAS =
  'cnpj, razao_social, nome_fantasia, cep, logradouro, numero, complemento, bairro, cidade, uf, fuso_horario, logo_url';
const BUCKET = 'tenant-logos';

type LinhaDaEmpresa = Partial<Record<keyof DadosDaEmpresa, string | null>>;

function deLinha(linha: LinhaDaEmpresa | null): DadosDaEmpresa {
  const dados = { ...EMPRESA_VAZIA };
  if (!linha) return dados;
  for (const chave of Object.keys(EMPRESA_VAZIA) as (keyof DadosDaEmpresa)[]) {
    const valor = linha[chave];
    if (valor !== null && valor !== undefined) (dados as Record<string, unknown>)[chave] = valor;
  }
  dados.cnpj = formatCNPJ(dados.cnpj);
  return dados;
}

function vazioViraNulo(valor: string): string | null {
  const limpo = valor.trim();
  return limpo ? limpo : null;
}

/**
 * O CNPJ da conta vai ao banco só com dígitos: é assim que o autocadastro (`register-tenant`) grava
 * e procura conta repetida. Gravado com máscara, o CNPJ deixava de ser achado e abria a porta para
 * uma segunda conta com o mesmo CNPJ. A máscara volta na leitura, só para a tela.
 */
function cnpjParaGravar(valor: string): string | null {
  return vazioViraNulo(unformatCNPJ(valor));
}

export const empresaService = {
  async buscar(tenantId: string): Promise<DadosDaEmpresa> {
    const { data, error } = await db.from('tenants').select(COLUNAS).eq('id', tenantId).maybeSingle();
    if (error) throw error;
    return deLinha(data as LinhaDaEmpresa | null);
  },

  /** Grava o que estiver preenchido; o nome da conta passa a ser o fantasia (ou a razão social). */
  async salvar(tenantId: string, dados: DadosDaEmpresa): Promise<void> {
    const nome = nomeDeExibicao(dados);
    const { error } = await db
      .from('tenants')
      .update({
        cnpj: cnpjParaGravar(dados.cnpj),
        razao_social: vazioViraNulo(dados.razao_social),
        nome_fantasia: vazioViraNulo(dados.nome_fantasia),
        cep: vazioViraNulo(dados.cep),
        logradouro: vazioViraNulo(dados.logradouro),
        numero: vazioViraNulo(dados.numero),
        complemento: vazioViraNulo(dados.complemento),
        bairro: vazioViraNulo(dados.bairro),
        cidade: vazioViraNulo(dados.cidade),
        uf: vazioViraNulo(dados.uf.toUpperCase()),
        fuso_horario: dados.fuso_horario,
        ...(nome ? { name: nome } : {}),
      })
      .eq('id', tenantId);
    if (error) throw error;
  },

  /** Envia na pasta da conta (a policy do bucket exige) e grava a URL pública. */
  async enviarLogo(tenantId: string, arquivo: File): Promise<void> {
    const extensao = arquivo.name.split('.').pop()?.toLowerCase() || 'png';
    const caminho = `${tenantId}/logo-${Date.now()}.${extensao}`;
    const { error } = await db.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) throw error;
    const { data } = db.storage.from(BUCKET).getPublicUrl(caminho);
    const { error: erroDaConta } = await db.from('tenants').update({ logo_url: data.publicUrl }).eq('id', tenantId);
    if (erroDaConta) throw erroDaConta;
  },

  async removerLogo(tenantId: string): Promise<void> {
    const { error } = await db.from('tenants').update({ logo_url: null }).eq('id', tenantId);
    if (error) throw error;
  },

  /**
   * O cadastro de quem está na tela. O valor mensal não sai do banco: uma contagem com filtro diz
   * se há algum valor acima de zero no vínculo.
   */
  async buscarMeuCadastro(tenantId: string, userId: string): Promise<MeuCadastroNoTime | null> {
    const { data, error } = await db
      .from('employees')
      .select('id, cargo, tipo_contratacao')
      .eq('tenant_id', tenantId)
      .eq('auth_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { count, error: erroDoValor } = await db
      .from('employees')
      .select('id', { count: 'exact', head: true })
      .eq('id', data.id)
      .or('salario_mensal.gt.0,pro_labore.gt.0,valor_contrato_pj.gt.0,bolsa_auxilio.gt.0');
    if (erroDoValor) throw erroDoValor;
    return {
      employeeId: data.id as string,
      cargo: (data.cargo as string | null) ?? null,
      vinculo: (data.tipo_contratacao as string | null) ?? null,
      valorPreenchido: (count ?? 0) > 0,
    };
  },
};
