import { rpc, tabela } from '@/services/prospectingTables';
import { todasAsPaginas } from '@/lib/paginacao';
import type { ProspectAttachment } from '@/lib/prospectAttachments';
import { discardUpdate, reopenUpdate, stageUpdate } from '@/lib/prospecting/transitions';
import {
  toISODate,
  type PendingTaskLite,
  type ProspectActivityWithOwner,
  type ProspectContactRole,
  type ProspectFileDB,
  type ProspectStage,
  type ProspectTaskDB,
  type ProspectWithCompany,
} from '@/types/prospect';
import { fetchEvidenciasBant } from '@/services/bantService';
import { bantDaOportunidade, oQueFaltaParaQualificar, qualificarDispensaBant } from '@/lib/prospecting/bant';
import type { ActivityLite, ProspectStageChangeDB } from '@/types/prospectMetrics';

/**
 * Sem embed de `employees`: a policy de co-membro foi removida em PUL-162, então o embed
 * volta vazio para quem não é admin/gerente e o nome do responsável sumiria em silêncio.
 * A identidade vem do diretório (`useEmployeeDirectory`), como no resto do app.
 */
const PROSPECT_SELECT = [
  '*',
  'company:prospect_companies!prospects_company_id_fkey(*)',
  // Os contatos da oportunidade (09/10/2026), com papel e os dados da pessoa.
  'contacts:prospect_opportunity_contacts!prospect_opportunity_contacts_prospect_id_fkey(contact_id, role, created_at, ' +
    'contact:prospect_contacts!prospect_opportunity_contacts_contact_id_fkey(id, company_id, name, role, email, phone, linkedin_url, instagram_url))',
].join(', ');

export interface CreateProspectInput {
  tenant_id: string;
  company_id: string;
  /** Nome da oportunidade; vazio = nome da empresa. */
  title?: string | null;
  /**
   * Caminho antigo (MCP, seed): a pessoa do card. Com ela, os campos de contato abaixo são
   * ignorados. Sem ela e sem nenhum campo de contato, a oportunidade nasce sem contato
   * (09/10/2026) — a tela vincula as pessoas depois, com `addOpportunityContact`.
   */
  contact_id?: string;
  contact_name?: string;
  contact_role?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  linkedin_url?: string | null;
  instagram_url?: string | null;
  primary_channel: string;
  owner_id?: string | null;
  lever?: string | null;
  /** Valor estimado antes do orçamento (29/09/2026). */
  estimated_value?: number | null;
  notes?: string | null;
  created_by?: string | null;
  /** Etapa de entrada; ausente = A abordar (padrão do banco). A base entra em Qualificação. */
  stage?: ProspectStage;
}

/**
 * Campos do NEGÓCIO. Os da pessoa (nome, cargo, e-mail, telefone, redes) se editam no contato
 * (`prospectContactService.update`), que vale para todos os cards dela.
 */
export type UpdateProspectInput = Partial<
  Pick<CreateProspectInput, 'company_id' | 'title' | 'primary_channel' | 'owner_id' | 'lever' | 'estimated_value' | 'notes'>
> & {
  /** O serviço da Oportunidade (US-0091); o banco recusa trocar com orçamento enviado ou aceito. */
  service_id?: string | null;
};

/** Página a página: o PostgREST corta em 1000 linhas sem erro, e o quadro perderia cards. */
export async function fetchProspects(tenantId: string): Promise<ProspectWithCompany[]> {
  return todasAsPaginas<ProspectWithCompany>((de, ate) =>
    tabela('prospects')
      .select(PROSPECT_SELECT)
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .order('id')
      .range(de, ate),
  );
}

export async function fetchProspectById(id: string): Promise<ProspectWithCompany | null> {
  const { data, error } = await tabela('prospects')
    .select(PROSPECT_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ProspectWithCompany) ?? null;
}

export async function createProspect(input: CreateProspectInput): Promise<ProspectWithCompany> {
  const { data, error } = await tabela('prospects')
    .insert(input)
    .select(PROSPECT_SELECT)
    .single();
  if (error) throw error;
  return data as unknown as ProspectWithCompany;
}

export async function updateProspect(id: string, updates: UpdateProspectInput): Promise<void> {
  const { error } = await tabela('prospects').update(updates).eq('id', id);
  if (error) throw error;
}

/**
 * Passa a oportunidade para outra empresa: o CNPJ digitado na ficha já era de uma empresa
 * cadastrada (07/10/2026). As pessoas da oportunidade acompanham só se a empresa atual delas
 * era a do card — quem já está em outra conta não é movido (ADR-0045: a empresa da pessoa não
 * propaga).
 */
export async function moveProspectToCompany(
  card: Pick<ProspectWithCompany, 'id' | 'company_id' | 'contacts'>,
  companyId: string,
): Promise<void> {
  const { error } = await tabela('prospects').update({ company_id: companyId }).eq('id', card.id);
  if (error) throw error;
  const pessoas = (card.contacts ?? []).map((c) => c.contact_id);
  if (pessoas.length === 0) return;
  const { error: erroDasPessoas } = await tabela('prospect_contacts')
    .update({ company_id: companyId })
    .in('id', pessoas)
    .eq('company_id', card.company_id);
  if (erroDasPessoas) throw erroDasPessoas;
}

// --------------------------------------------------------------------------
// Contatos da oportunidade (09/10/2026)
// --------------------------------------------------------------------------

/**
 * Vincula uma pessoa à oportunidade. O tenant vem da oportunidade (trigger
 * `prospect_opportunity_contacts_guard`), e a primeira pessoa vira o contato principal.
 */
export async function addOpportunityContact(input: {
  prospect_id: string;
  contact_id: string;
  role?: ProspectContactRole | null;
  created_by?: string | null;
}): Promise<void> {
  const { error } = await tabela('prospect_opportunity_contacts').insert({
    prospect_id: input.prospect_id,
    contact_id: input.contact_id,
    role: input.role ?? null,
    created_by: input.created_by ?? null,
  });
  if (error) throw error;
}

export async function updateOpportunityContactRole(
  prospectId: string,
  contactId: string,
  role: ProspectContactRole | null,
): Promise<void> {
  const { error } = await tabela('prospect_opportunity_contacts')
    .update({ role })
    .eq('prospect_id', prospectId)
    .eq('contact_id', contactId);
  if (error) throw error;
}

/** Tira a pessoa da oportunidade; ela continua em Contatos, e as atividades dela ficam. */
export async function removeOpportunityContact(prospectId: string, contactId: string): Promise<void> {
  const { error } = await tabela('prospect_opportunity_contacts')
    .delete()
    .eq('prospect_id', prospectId)
    .eq('contact_id', contactId);
  if (error) throw error;
}

/**
 * Movimento manual de etapa. Com `occurredOn`, o histórico de etapa guarda o dia do fato em
 * vez do dia do clique — a reunião que aconteceu ontem e foi registrada hoje.
 *
 * Para AVANÇAR, `em_cadencia`, `respondeu` e `sem_resposta` NÃO passam por aqui: quem
 * decide as três é o registro de atividade, no banco. Deixar a tela escrevê-las criaria um
 * segundo dono da mesma regra. Para VOLTAR (`previousStagesOf`, 01/10/2026), qualquer etapa
 * de trabalho passa: é correção, e a atividade registrada continua valendo.
 */
/** A oportunidade ainda não tem o BANT para entrar em "Oportunidade qualificada" (US-0022). */
export class BantInsuficiente extends Error {}

const ETAPA_QUALIFICADA: ProspectStage = 'qualificado';

/**
 * Regra do BANT na entrada em "Oportunidade qualificada": nota 75 e nenhum "Não atende". Voltar
 * de Ganho ou Perda para ela é correção e não passa pela regra (como o "Voltar para…"); de Proposta
 * não há volta (US-0092), e o banco recusa com a frase da trava.
 */
async function exigirBantParaQualificar(id: string): Promise<void> {
  const oportunidade = await fetchProspectById(id);
  if (!oportunidade || qualificarDispensaBant(oportunidade.stage)) return;
  const falta = oQueFaltaParaQualificar(bantDaOportunidade(oportunidade, await fetchEvidenciasBant(id)));
  if (falta) throw new BantInsuficiente(falta);
}

/**
 * `serviceId` (US-0091): o serviço escolhido ao qualificar (ou ao registrar Ganho sem serviço). Sem
 * data do fato, vai no mesmo UPDATE da etapa; com data, a RPC só move a etapa, então o serviço é
 * gravado antes.
 */
export async function updateProspectStage(id: string, stage: ProspectStage, occurredOn?: string, serviceId?: string | null): Promise<void> {
  if (stage === ETAPA_QUALIFICADA) await exigirBantParaQualificar(id);
  if (occurredOn && serviceId) await definirServico(id, serviceId);
  const { error } = occurredOn
    ? await rpc('set_prospect_stage', { p_prospect_id: id, p_stage: stage, p_occurred_on: occurredOn })
    : await tabela('prospects').update(stageUpdate(stage, serviceId)).eq('id', id);
  if (error) throw error;
}

/** Grava o serviço da Oportunidade (US-0091). */
export async function definirServico(id: string, serviceId: string): Promise<void> {
  const { error } = await tabela('prospects').update({ service_id: serviceId }).eq('id', id);
  if (error) throw error;
}

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

/**
 * Desfazer o Ganho (US-0092, decidido em 03/12/2026): volta a Proposta, e o banco devolve o
 * orçamento Aceito a Enviado. O Ganho antigo sem orçamento Aceito nem Enviado o banco leva à
 * Oportunidade qualificada, como antes. Devolve a etapa em que a Oportunidade ficou.
 */
export async function desfazerGanho(id: string): Promise<ProspectStage> {
  const { data, error } = await tabela('prospects').update({ stage: ETAPA_PROPOSTA }).eq('id', id).select('stage').single();
  if (error) throw error;
  return (data as { stage: ProspectStage }).stage;
}

export async function discardProspect(id: string, reason: string): Promise<void> {
  const { error } = await tabela('prospects').update(discardUpdate(reason)).eq('id', id);
  if (error) throw error;
}

export async function reopenProspect(id: string): Promise<void> {
  const { error } = await tabela('prospects').update(reopenUpdate()).eq('id', id);
  if (error) throw error;
}

export async function deleteProspect(id: string): Promise<void> {
  const { error } = await tabela('prospects').delete().eq('id', id);
  if (error) throw error;
}

// --------------------------------------------------------------------------
// Atividades
// --------------------------------------------------------------------------

export interface RegisterActivityInput {
  tenant_id: string;
  prospect_id: string;
  /** Com quem foi (09/10/2026). Opcional. */
  contact_id?: string | null;
  channel: string;
  got_response?: boolean;
  activity_date?: string;
  notes?: string | null;
  attachments?: ProspectAttachment[];
  owner_id?: string | null;
  created_by?: string | null;
}

/**
 * Registra uma atividade. É a escrita mais importante do módulo e tem que caber num clique.
 *
 * Não envia número do toque nem próxima data: quem conta e agenda é o trigger
 * `prospect_activities_advance`, no banco. Calcular aqui duplicaria a cadência.
 */
export async function registerActivity(input: RegisterActivityInput): Promise<ProspectActivityWithOwner> {
  const { data, error } = await tabela('prospect_activities')
    .insert({
      tenant_id: input.tenant_id,
      prospect_id: input.prospect_id,
      // Ausente vira NULL no banco: "com quem" é opcional.
      contact_id: input.contact_id,
      channel: input.channel,
      got_response: input.got_response ?? false,
      activity_date: input.activity_date ?? toISODate(new Date()),
      notes: input.notes ?? null,
      attachments: input.attachments ?? [],
      owner_id: input.owner_id ?? null,
      created_by: input.created_by ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as unknown as ProspectActivityWithOwner;
}

export interface UpdateActivityInput {
  id: string;
  channel: string;
  contact_id: string | null;
  notes: string | null;
  attachments: ProspectAttachment[];
}

/**
 * Edita o conteúdo de uma atividade: canal, com quem, relato e anexos.
 *
 * `got_response`, `sequence_no` e `activity_date` ficam de FORA de propósito. Os três já
 * produziram efeito quando a atividade foi criada — o trigger contou o toque, agendou a
 * próxima data e, se houve resposta, moveu a etapa. Reescrevê-los aqui mudaria a métrica
 * sem desfazer o efeito, e a linha do tempo passaria a contar uma história que o card não
 * viveu. Corrigir um desses exige apagar a atividade e registrar de novo.
 */
export async function updateActivity(input: UpdateActivityInput): Promise<void> {
  const { error } = await tabela('prospect_activities')
    .update({
      channel: input.channel,
      contact_id: input.contact_id,
      notes: input.notes,
      attachments: input.attachments,
    })
    .eq('id', input.id);
  if (error) throw error;
}

export async function fetchProspectActivities(prospectId: string): Promise<ProspectActivityWithOwner[]> {
  const { data, error } = await tabela('prospect_activities')
    .select('*, contact:prospect_contacts!prospect_activities_contact_id_fkey(id, name)')
    .eq('prospect_id', prospectId)
    .order('sequence_no', { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as ProspectActivityWithOwner[];
}

// --------------------------------------------------------------------------
// Métricas por período
// --------------------------------------------------------------------------

const ATIVIDADE_LEVE = 'prospect_id, activity_date, sequence_no, got_response';

/** Todas as atividades com resposta: a 1ª resposta de um contato pode ser bem antiga. */
export async function fetchResponseActivities(tenantId: string): Promise<ActivityLite[]> {
  return todasAsPaginas((de, ate) =>
    tabela('prospect_activities')
      .select(ATIVIDADE_LEVE)
      .eq('tenant_id', tenantId)
      .eq('got_response', true)
      .order('id')
      .range(de, ate),
  );
}

export async function fetchActivitiesSince(tenantId: string, since: string): Promise<ActivityLite[]> {
  return todasAsPaginas((de, ate) =>
    tabela('prospect_activities')
      .select(ATIVIDADE_LEVE)
      .eq('tenant_id', tenantId)
      .gte('activity_date', since)
      .order('id')
      .range(de, ate),
  );
}

export async function fetchStageChanges(tenantId: string): Promise<ProspectStageChangeDB[]> {
  return todasAsPaginas((de, ate) =>
    tabela('prospect_stage_changes')
      .select('prospect_id, from_stage, to_stage, discard_reason, occurred_on, source')
      .eq('tenant_id', tenantId)
      .order('id')
      .range(de, ate),
  );
}

/**
 * Desfaz o último registro.
 *
 * O contador do contato NÃO volta atrás: `activity_count` só cresce, e o índice único
 * (prospect_id, sequence_no) recusaria reaproveitar o número. O desfazer serve para o
 * clique errado sumir da lista da pessoa, não para reescrever o histórico da cadência.
 */
export async function deleteActivity(id: string): Promise<void> {
  const { error } = await tabela('prospect_activities').delete().eq('id', id);
  if (error) throw error;
}

// --------------------------------------------------------------------------
// Arquivos da oportunidade (09/10/2026)
// --------------------------------------------------------------------------

/** Os anexados direto na ficha, do mais recente ao mais antigo. Os de atividade vêm com ela. */
export async function fetchProspectFiles(prospectId: string): Promise<ProspectFileDB[]> {
  const { data, error } = await tabela('prospect_files')
    .select('*')
    .eq('prospect_id', prospectId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as ProspectFileDB[];
}

/** O arquivo já subiu para o bucket: aqui só se registra. Tenant e pasta são conferidos no banco. */
export async function createProspectFile(input: {
  prospect_id: string;
  anexo: ProspectAttachment;
  created_by?: string | null;
}): Promise<void> {
  const { path, name, size, type } = input.anexo;
  const { error } = await tabela('prospect_files').insert({
    prospect_id: input.prospect_id,
    path,
    name,
    size,
    type,
    created_by: input.created_by ?? null,
  });
  if (error) throw error;
}

export async function deleteProspectFile(id: string): Promise<void> {
  const { error } = await tabela('prospect_files').delete().eq('id', id);
  if (error) throw error;
}

// --------------------------------------------------------------------------
// Tarefas
// --------------------------------------------------------------------------

export interface CreateTaskInput {
  prospect_id: string;
  description: string;
  due_date: string;
  created_by?: string | null;
}

/** Tenant e responsável vêm do contato, pelo trigger `prospect_tasks_inherit_parent`. */
export async function createTask(input: CreateTaskInput): Promise<ProspectTaskDB> {
  const { data, error } = await tabela('prospect_tasks')
    .insert({
      prospect_id: input.prospect_id,
      description: input.description,
      due_date: input.due_date,
      created_by: input.created_by ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as ProspectTaskDB;
}

export interface UpdateTaskInput {
  id: string;
  description?: string;
  due_date?: string;
  done_at?: string | null;
  done_by?: string | null;
}

export async function updateTask({ id, ...updates }: UpdateTaskInput): Promise<void> {
  const { error } = await tabela('prospect_tasks').update(updates).eq('id', id);
  if (error) throw error;
}

export async function fetchProspectTasks(prospectId: string): Promise<ProspectTaskDB[]> {
  const { data, error } = await tabela('prospect_tasks')
    .select('*')
    .eq('prospect_id', prospectId)
    .order('due_date');
  if (error) throw error;
  return (data || []) as ProspectTaskDB[];
}

/** Todas as tarefas pendentes da organização: a base dos avisos de vencimento do quadro. */
export async function fetchPendingTasks(tenantId: string): Promise<PendingTaskLite[]> {
  return todasAsPaginas((de, ate) =>
    tabela('prospect_tasks')
      .select('prospect_id, due_date, description')
      .eq('tenant_id', tenantId)
      .is('done_at', null)
      .order('id')
      .range(de, ate),
  );
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await tabela('prospect_tasks').delete().eq('id', id);
  if (error) throw error;
}

// --------------------------------------------------------------------------
// Ganho
// --------------------------------------------------------------------------

/**
 * Fechamos negócio (28/09/2026). A RPC move para Ganho e data o histórico pelo dia do
 * fechamento; as regras (só de Proposta, com o orçamento enviado, US-0092) moram no banco.
 * `budgetId` é o orçamento que o cliente aceitou: com mais de um Enviado o banco exige a escolha;
 * nulo, vale o já Aceito ou o único Enviado. Chamar de novo em quem já está em Ganho corrige data
 * e valor (`value` nulo é o ganho sem valor, só na correção dos Ganhos antigos).
 */
export async function markProspectWon(
  id: string,
  wonOn: string,
  value: number | null,
  budgetId: string | null = null,
  serviceId: string | null = null,
): Promise<void> {
  // Ganho de quem ainda não tem serviço (US-0091): o serviço é gravado antes do Ganho.
  if (serviceId) await definirServico(id, serviceId);
  const { error } = await rpc('mark_prospect_won', { p_prospect_id: id, p_won_on: wonOn, p_value: value, p_budget_id: budgetId });
  if (error) throw error;
}
