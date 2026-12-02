import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { aliquotaDoLancamento, numeroDoTexto, rotuloDaApuracao } from '@/lib/financeiro/impostos';
import {
  TipoDoArquivoDoDas,
  type AliquotaVigente,
  type DasDoMes,
  type DasOriginal,
  type LancamentoDoDas,
} from '@/types/impostos';

/**
 * Financeiro › Impostos (US-0072). `db` sem o genérico do schema: a tabela e a RPC novas ainda não
 * estão nos tipos gerados. O PDF fica no bucket privado `das-guias`, na pasta da conta.
 */
const db = supabase as unknown as SupabaseClient;
const BUCKET = 'das-guias';
/** Violação de unicidade: a conta já tem DAS nessa apuração (`UNIQUE (tenant_id, apuracao)`). */
const UNICIDADE = '23505';

interface LinhaDoDas {
  id: string;
  apuracao: string;
  vencimento: string | null;
  valor: number | string | null;
  receita_bruta: number | string | null;
  aliquota_efetiva: number | string;
  pdf_path: string | null;
}

function numero(v: number | string | null): number | null {
  return v === null ? null : Number(v);
}

function deLinha(l: LinhaDoDas): DasDoMes {
  return {
    id: l.id,
    apuracao: l.apuracao,
    vencimento: l.vencimento,
    valor: numero(l.valor),
    receitaBruta: numero(l.receita_bruta),
    aliquotaEfetiva: Number(l.aliquota_efetiva),
    pdfPath: l.pdf_path,
  };
}

async function enviarPdf(tenantId: string, apuracao: string, arquivo: File): Promise<string> {
  const caminho = `${tenantId}/${apuracao}-${Date.now()}.pdf`;
  const { error } = await db.storage.from(BUCKET).upload(caminho, arquivo, { contentType: TipoDoArquivoDoDas.PDF });
  if (error) throw error;
  return caminho;
}

type LinhaGravada = Omit<LinhaDoDas, 'id'> & { tenant_id: string };

/** Corrigir altera a própria linha (pelo `id`), mesmo mudando a apuração; lançar grava um por apuração. */
async function gravar(linha: LinhaGravada, original: DasOriginal | null): Promise<PostgrestError | null> {
  const tabela = db.from('das_do_mes');
  const { error } = original
    ? await tabela.update(linha).eq('id', original.id).eq('tenant_id', linha.tenant_id)
    : await tabela.upsert(linha, { onConflict: 'tenant_id,apuracao' });
  return error;
}

function erroAoGravar(error: PostgrestError, apuracao: string): Error | PostgrestError {
  if (error.code !== UNICIDADE) return error;
  return new Error(`Já existe um DAS de ${rotuloDaApuracao(apuracao)}. Corrija aquele lançamento.`);
}

export const impostosService = {
  async listar(tenantId: string, ano: number): Promise<DasDoMes[]> {
    const { data, error } = await db
      .from('das_do_mes')
      .select('id, apuracao, vencimento, valor, receita_bruta, aliquota_efetiva, pdf_path')
      .eq('tenant_id', tenantId)
      .gte('apuracao', `${ano}-01-01`)
      .lte('apuracao', `${ano}-12-01`)
      .order('apuracao', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as LinhaDoDas[]).map(deLinha);
  },

  /** Os últimos `quantos` DAS lançados, do mais antigo para o mais recente (para a curva). */
  async ultimos(tenantId: string, quantos: number): Promise<DasDoMes[]> {
    const { data, error } = await db
      .from('das_do_mes')
      .select('id, apuracao, vencimento, valor, receita_bruta, aliquota_efetiva, pdf_path')
      .eq('tenant_id', tenantId)
      .order('apuracao', { ascending: false })
      .limit(quantos);
    if (error) throw error;
    return ((data ?? []) as LinhaDoDas[]).map(deLinha).reverse();
  },

  /** Ano do primeiro DAS lançado; nulo sem nenhum. */
  async primeiroAno(tenantId: string): Promise<number | null> {
    const { data, error } = await db
      .from('das_do_mes')
      .select('apuracao')
      .eq('tenant_id', tenantId)
      .order('apuracao', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? Number((data as { apuracao: string }).apuracao.slice(0, 4)) : null;
  },

  /**
   * Grava o lançamento do mês e, se houver, o PDF. Com `original`, corrige aquela linha; sem,
   * lança (um por apuração). Devolve a alíquota gravada.
   */
  async salvar(tenantId: string, l: LancamentoDoDas, arquivo: File | null, original: DasOriginal | null): Promise<number> {
    const apuracao = `${l.apuracao}-01`;
    const aliquota = aliquotaDoLancamento(l);
    if (aliquota === null) throw new Error('Informe a alíquota, ou o valor e a receita bruta.');
    const pdf_path = arquivo ? await enviarPdf(tenantId, l.apuracao, arquivo) : (original?.pdfPath ?? null);
    const error = await gravar(
      {
        tenant_id: tenantId,
        apuracao,
        vencimento: l.vencimento || null,
        valor: numeroDoTexto(l.valor),
        receita_bruta: numeroDoTexto(l.receitaBruta),
        aliquota_efetiva: aliquota,
        pdf_path,
      },
      original,
    );
    if (error) throw erroAoGravar(error, apuracao);
    return aliquota;
  },

  async linkDoPdf(caminho: string): Promise<string> {
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(caminho, 60);
    if (error) throw error;
    return data.signedUrl;
  },

  /** A alíquota de impostos da versão do Financeiro que vale hoje, e a anterior. */
  async aliquotaVigente(tenantId: string, hoje: string): Promise<AliquotaVigente | null> {
    const { data, error } = await db
      .from('financial_settings')
      .select('taxes_percent, effective_from')
      .eq('tenant_id', tenantId)
      .lte('effective_from', hoje)
      .order('effective_from', { ascending: false })
      .limit(2);
    if (error) throw error;
    const [atual, anterior] = (data ?? []) as { taxes_percent: number; effective_from: string }[];
    if (!atual) return null;
    return {
      aliquota: Number(atual.taxes_percent),
      desde: atual.effective_from,
      anterior: anterior ? { aliquota: Number(anterior.taxes_percent), desde: anterior.effective_from } : null,
    };
  },

  async definirAliquota(tenantId: string, aliquota: number, vigencia: string): Promise<void> {
    const { error } = await db.rpc('definir_aliquota_dos_orcamentos', {
      _tenant_id: tenantId,
      _aliquota: aliquota,
      _vigencia: vigencia,
    });
    if (error) throw error;
  },
};
