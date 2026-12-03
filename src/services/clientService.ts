import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { tabela } from '@/services/prospectingTables';
import { countCommercialContactsByClient } from '@/services/commercialContactService';
import type { ClientDB, CreateClientInput, OpcoesDoFiltroDeClientes } from '@/types/client';
import { MESES_DE_ENCERRAMENTO_RECENTE, STATUS_CONCLUIDO, STATUS_EM_ANDAMENTO } from '@/lib/clientesDoFiltro.constants';
import { STATUS_CANCELADO } from '@/lib/projetoCancelado';
import { format, subMonths } from 'date-fns';

export interface ClienteDoFiltro {
  id: string;
  company_name: string;
  trading_name: string | null;
}

export type ClienteDaCarteira = Database['public']['Functions']['carteira_de_clientes']['Returns'][number];

/** O `or` do PostgREST com os projetos que contam como recentes para o filtro de clientes. */
function projetoRecente({ incluirCanceladoRecente = false }: OpcoesDoFiltroDeClientes): string {
  const desde = format(subMonths(new Date(), MESES_DE_ENCERRAMENTO_RECENTE), 'yyyy-MM-dd');
  const recentes = [
    `status.in.(${STATUS_EM_ANDAMENTO.join(',')})`,
    `and(status.eq.${STATUS_CONCLUIDO},completed_date.gte.${desde})`,
  ];
  if (incluirCanceladoRecente) recentes.push(`and(status.eq.${STATUS_CANCELADO},cancelled_at.gte.${desde})`);
  return recentes.join(',');
}

export const clientService = {
  /**
   * US-0048: clientes dos filtros do Portfólio e de Análises — só os que têm projeto em
   * andamento ou concluído nos últimos meses, não o cadastro inteiro. Com
   * `incluirCanceladoRecente` (US-0090, só nas Análises), também o cancelado no mesmo período.
   */
  async comProjetoRecente(tenantId: string, opcoes: OpcoesDoFiltroDeClientes = {}): Promise<ClienteDoFiltro[]> {
    const { data, error } = await supabase
      .from('projects')
      .select('client:clients(id, company_name, trading_name)')
      .eq('tenant_id', tenantId)
      .not('client_id', 'is', null)
      .or(projetoRecente(opcoes));
    if (error) throw error;
    const porId = new Map<string, ClienteDoFiltro>();
    for (const { client } of data ?? []) if (client) porId.set(client.id, client);
    return [...porId.values()].sort((a, b) => a.company_name.localeCompare(b.company_name, 'pt-BR'));
  },

  /** US-0049: a carteira da aba Clientes de Empresas — empresas com Ganho ou projeto (ADR-0056). */
  async carteira(tenantId: string): Promise<ClienteDaCarteira[]> {
    const { data, error } = await supabase.rpc('carteira_de_clientes', { p_tenant: tenantId });
    if (error) throw error;
    return data ?? [];
  },

  /** A empresa ligada ao cliente, se houver (US-0049): com ela, a identificação vem da empresa. */
  async empresaLigada(clientId: string): Promise<string | null> {
    const { data, error } = await tabela('prospect_companies')
      .select('id')
      .eq('client_id', clientId)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data?.id ?? null;
  },

  async getAll(tenantId: string): Promise<ClientDB[]> {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('company_name');

    if (error) {
      console.error('Error fetching clients:', error);
      throw error;
    }

    return data || [];
  },

  async getById(id: string, tenantId?: string): Promise<ClientDB | null> {
    let query = supabase.from('clients').select('*').eq('id', id);
    if (tenantId) query = query.eq('tenant_id', tenantId);
    const { data, error } = await query.single();

    if (error) {
      console.error('Error fetching client:', error);
      return null;
    }

    return data;
  },

  async create(input: CreateClientInput, tenantId: string): Promise<ClientDB> {
    const { data, error } = await supabase
      .from('clients')
      .insert({
        tenant_id: tenantId,
        company_name: input.companyName,
        trading_name: input.tradingName || null,
        cnpj: input.cnpj || null,
        cep: input.cep || null,
        logradouro: input.logradouro || null,
        numero: input.numero || null,
        complemento: input.complemento || null,
        bairro: input.bairro || null,
        cidade: input.cidade || null,
        estado: input.estado || null,
        logo_url: input.logoUrl || null,
        contact_name: input.contactName || null,
        contact_email: input.contactEmail || null,
        contact_phone: input.contactPhone || null,
        segment: input.segment || null,
        website: input.website || null,
        notes: input.notes || null,
        status: input.status,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating client:', error);
      throw error;
    }

    return data;
  },

  async update(id: string, updates: Partial<CreateClientInput>): Promise<ClientDB> {
    const updateData: Record<string, unknown> = {};

    if (updates.companyName !== undefined) updateData.company_name = updates.companyName;
    if (updates.tradingName !== undefined) updateData.trading_name = updates.tradingName || null;
    if (updates.cnpj !== undefined) updateData.cnpj = updates.cnpj || null;
    if (updates.cep !== undefined) updateData.cep = updates.cep || null;
    if (updates.logradouro !== undefined) updateData.logradouro = updates.logradouro || null;
    if (updates.numero !== undefined) updateData.numero = updates.numero || null;
    if (updates.complemento !== undefined) updateData.complemento = updates.complemento || null;
    if (updates.bairro !== undefined) updateData.bairro = updates.bairro || null;
    if (updates.cidade !== undefined) updateData.cidade = updates.cidade || null;
    if (updates.estado !== undefined) updateData.estado = updates.estado || null;
    if (updates.logoUrl !== undefined) updateData.logo_url = updates.logoUrl || null;
    if (updates.contactName !== undefined) updateData.contact_name = updates.contactName || null;
    if (updates.contactEmail !== undefined) updateData.contact_email = updates.contactEmail || null;
    if (updates.contactPhone !== undefined) updateData.contact_phone = updates.contactPhone || null;
    if (updates.segment !== undefined) updateData.segment = updates.segment || null;
    if (updates.website !== undefined) updateData.website = updates.website || null;
    if (updates.notes !== undefined) updateData.notes = updates.notes || null;
    if (updates.status !== undefined) updateData.status = updates.status;

    const { data, error } = await supabase
      .from('clients')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating client:', error);
      throw error;
    }

    return data;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from('clients')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting client:', error);
      throw error;
    }
  },

  async getRelationCounts(
    clientId: string,
    tenantId: string,
  ): Promise<{ opportunities: number; projects: number }> {
    // "Oportunidades" são os contatos da Prospecção das empresas ligadas ao cliente
    // (29/09/2026). Sem `prospeccao:ler` a RLS nega; aí conta zero em vez de quebrar.
    const [opps, projs] = await Promise.all([
      countCommercialContactsByClient(tenantId, clientId).catch(() => 0),
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('client_id', clientId),
    ]);

    return {
      opportunities: opps,
      projects: projs.count ?? 0,
    };
  },

  async search(query: string, tenantId: string): Promise<ClientDB[]> {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('tenant_id', tenantId)
      .or(`company_name.ilike.%${query}%,trading_name.ilike.%${query}%,cnpj.ilike.%${query}%`)
      .order('company_name');

    if (error) {
      console.error('Error searching clients:', error);
      throw error;
    }

    return data || [];
  },
};
