/**
 * og-pulse MCP Prospecção
 *
 * Opera a Prospecção do Origami Pulse pelo chat — o quadro comercial de ponta a ponta, do
 * primeiro toque ao Ganho ou Perda: buscar e cadastrar empresas e contatos, registrar
 * atividades e tarefas, mover etapas, registrar o desfecho e ler as métricas.
 *
 * Entra com as credenciais da própria pessoa e opera SOB A RLS, como `apps/mcp-activities`:
 * sem `prospeccao:ler` não lê nada, sem `prospeccao:editar` não escreve nada.
 *
 * Desde 28/09/2026 não existe mais conversão em Oportunidade: o contato termina aqui mesmo,
 * em Ganho (o aceite do orçamento enviado, que desde a US-0093 cria o projeto no mesmo passo, pela RPC
 * `registrar_ganho_com_projeto`) ou Perda (motivo de lista fechada). Desde a US-0092 (03/12/2026) há a
 * etapa Proposta, a Oportunidade com orçamento enviado.
 * As regras dos dois moram no banco (`prospects_outcome_rules`), então tela e chat não divergem.
 *
 * Fica DE FORA, de propósito:
 *   - excluir contato e apagar atividade: irreversíveis, ficam para a tela;
 *   - anexos: o upload exige o bucket e o fluxo de `prospectAttachments`.
 *
 * Variáveis de ambiente: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, PULSE_EMAIL, PULSE_PASSWORD.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { INTERACTION_CHANNELS } from '@/lib/interactionChannels';
import { validateCNPJ } from '@/lib/masks';
import { CnpjLookupError, lookupCnpj } from '@/services/cnpjLookupService';
import { PERIOD_PRESET_OPTIONS, isCustomPreset } from '@/lib/prospecting/periods';
import { isManualStage } from '@/lib/prospecting/transitions';
import {
  PROSPECT_DISCARD_REASONS,
  PROSPECT_FUNNEL_STAGES,
  PROSPECT_LEVERS,
  PROSPECT_MANUAL_STAGES,
  PROSPECT_STAGE_META,
  PROSPECT_TERMINAL_STAGES,
  TIPOS_DE_CONTA,
  getDiscardReasonLabel,
  getProspectStageLabel,
  isProspectClosed,
  isProspectReadOnly,
  toISODate,
  type ProspectStage,
  type ProspectWithCompany,
} from '@/types/prospect';
import * as db from './data.js';
import * as dup from './duplicidade.js';
import * as fmt from './format.js';
import { inicioDaLeitura, relatorioDeMetricas } from './metricas.js';
import { PulseNotAuthenticatedError } from './supabase.js';
import type { FiltroDeTipoDeConta, PeriodPreset, PeriodSelection } from '@/types/prospectMetrics';
import { bantDaOportunidade, oQueFaltaParaQualificar, qualificarDispensaBant, rotuloDoEstado } from '@/lib/prospecting/bant';
import { criarProjetoDoGanho, registrarGanho } from './ganho.js';
import { exigirSaidaDaProposta, exigirSaidaDoGanho, levarParaProposta } from './proposta.js';
import type { CompanyFields, CompanyMatch, CompanyTarget, ContactFields, CorteDeCanal, ParcelaConfirmada, TaskListArgs } from './types.js';

// ── Vocabulário fechado, derivado das mesmas constantes da tela ─────────────

type Tupla = [string, ...string[]];
const valores = (lista: ReadonlyArray<{ value: string }>) => lista.map((i) => i.value) as Tupla;
const descrever = (lista: ReadonlyArray<{ value: string; label: string }>) =>
  lista.map((i) => `${i.value} (${i.label})`).join(', ');

const CANAIS = valores(INTERACTION_CHANNELS);
const ALAVANCAS = valores(PROSPECT_LEVERS);
const TIPOS = valores(TIPOS_DE_CONTA);
const MOTIVOS = valores(PROSPECT_DISCARD_REASONS);
const ETAPAS = Object.keys(PROSPECT_STAGE_META) as Tupla;
const ETAPAS_MANUAIS = [...PROSPECT_MANUAL_STAGES] as Tupla;
const PERIODOS = valores(PERIOD_PRESET_OPTIONS);
const rotuloDasEtapas = (lista: readonly string[]) =>
  lista.map((e) => `${e} (${getProspectStageLabel(e)})`).join(', ');

const uuid = (campo: string) => z.string().uuid(`${campo} deve ser um UUID — use as tools de busca para obtê-lo.`);
const textoOpcional = (descricao: string) => z.string().max(300).optional().describe(descricao);
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.');

/** O dia de um fato que já aconteceu: reunião, venda, toque. O banco também recusa o futuro. */
function exigirPassado(dia: string | undefined, oQue: string): void {
  if (dia && dia > toISODate(new Date())) throw new db.ProspeccaoError(`A data ${oQue} não pode ser futura.`);
}

// ── Respostas ────────────────────────────────────────────────────────────────

function ok(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

function fail(text: string) {
  return { content: [{ type: 'text' as const, text: `❌ ${text}` }], isError: true };
}

/** Todo handler passa por aqui: erro conhecido vira frase, desconhecido vira log + frase. */
function executar<A>(handler: (args: A) => Promise<string>) {
  return async (args: A) => {
    try {
      return ok(await handler(args));
    } catch (erro) {
      if (erro instanceof db.ProspeccaoError || erro instanceof PulseNotAuthenticatedError) {
        return fail(erro.message);
      }
      console.error('[og-pulse-prospeccao]', erro);
      return fail('Erro inesperado ao falar com o Pulse. Tente de novo.');
    }
  };
}

function exigirEditavel(p: ProspectWithCompany): void {
  if (isProspectReadOnly(p)) {
    throw new db.ProspeccaoError(
      `${p.contact_name} foi convertido em oportunidade antes de 28/09/2026, quando a conversão existia — o contato é somente leitura.`,
    );
  }
}

function exigirCnpjValido(cnpj?: string): void {
  if (cnpj && !validateCNPJ(cnpj)) throw new db.ProspeccaoError('CNPJ inválido.');
}

async function resolverOpcional(responsavel?: string): Promise<string | undefined> {
  return responsavel ? db.resolverPessoa(responsavel) : undefined;
}

// ── Servidor ─────────────────────────────────────────────────────────────────

/**
 * Lido pelo cliente MCP antes de escolher ferramenta. Desde 29/09/2026 é o ÚNICO servidor
 * comercial: as ferramentas de Oportunidade saíram do og-pulse-drive.
 */
const INSTRUCOES = [
  'Prospecção (este servidor) é o quadro comercial de ponta a ponta: do primeiro toque ao fechamento. Todo pedido comercial pelo chat — empresa, contato, atividade, reunião, venda ou perda — é feito aqui.',
  'Cada contato termina em Ganho (fechamos negócio: mark_contact_won, só de Proposta — é o aceite do orçamento enviado ao cliente, que vira Aceito no mesmo passo, e o valor do Ganho é o dele) ou Perda (discard_contact, com motivo de lista fechada; em Proposta, o orçamento enviado vira Recusado com o mesmo motivo). Nenhum desfecho é automático: quem decide é a pessoa.',
  'O Ganho cria o projeto em Planejamento, com tudo herdado do orçamento, e pede três respostas da pessoa, como a tela: o GP do projeto, a confirmação das datas das parcelas (emissão da NF e vencimento; o valor não muda) e o CNPJ de faturamento — ou que fique pendente. Chame mark_contact_won sem elas: nada é gravado, e a resposta traz as parcelas sugeridas, os GPs possíveis e o CNPJ sugerido. Pergunte à pessoa e chame de novo com as respostas; nunca escolha por ela. Ganho já registrado sem projeto: create_project_from_win, com as mesmas perguntas.',
  'Proposta é a Oportunidade qualificada com orçamento enviado ao cliente: entra sozinha quando o orçamento é enviado, ou com move_contact_stage — se o orçamento ainda está em Rascunho, pergunte à pessoa se ele já foi enviado e só então use orcamento_enviado=true. Sem orçamento, não há Proposta. De Proposta só se sai para Ganho ou Perda: orçamento recusado ou vencido não devolve a Oportunidade; ela fica em Proposta com o aviso (get_contact mostra), até a nova versão do orçamento ser enviada ou a Perda. Com mais de um orçamento enviado, o Ganho pede o orcamento_id que o cliente aceitou — pergunte à pessoa.',
  'Antes de cadastrar, confira duplicidade com check_company_duplicates e list_contacts. Não chute valores: list_prospecting_options traz etapas, canais, alavancas, motivos de perda e responsáveis válidos.',
  'O fluxo começa na tela Empresas: a empresa escolhida entra em Qualificação, onde é estudada (desk research, site, LinkedIn, Instagram, pessoas em comum) antes de ir para A abordar. Cada oportunidade tem um BANT (Budget, Authority, Need, Timing): leia com get_bant e proponha evidências com propose_bant_evidence, sempre com a fonte. Você só sugere; quem aceita ou recusa é a pessoa, na tela. Para entrar em Oportunidade qualificada, o BANT precisa de nota comprovada 75 — só evidências aceitas contam, os indícios do Pulse não — e nenhum "Não atende"; o banco também confere. Ao levar para Oportunidade qualificada (move_contact_stage) ou registrar Ganho de quem ainda não tem serviço (mark_contact_won), envie servico_id: um serviço ativo de list_prospecting_options, de preferência o de maior fit da empresa (get_company). Sem ele, o banco recusa. O orçamento nasce com o serviço da Oportunidade, e o serviço não muda depois que um orçamento dela foi enviado ou aceito.',
  'Ao falar com a pessoa, use Prospecção, Ganho, Perda e Oportunidade qualificada — nunca "lead", "CRM" ou "funil".',
].join('\n');

const server = new McpServer({ name: 'og-pulse-prospeccao', version: '1.5.0' }, { instructions: INSTRUCOES });

const camposDeEmpresa = {
  cnpj: textoOpcional('CNPJ com ou sem máscara. Evita empresa duplicada.'),
  linkedin_url: textoOpcional('LinkedIn da empresa. Evita empresa duplicada.'),
  instagram_url: textoOpcional('Instagram da empresa: @perfil ou link.'),
  website: textoOpcional('Site da empresa.'),
  segment: textoOpcional('Segmento de mercado.'),
  tipo_conta: z
    .enum(TIPOS)
    .nullable()
    .optional()
    .describe(`Tipo de conta pelo faturamento: ${TIPOS_DE_CONTA.map((t) => `${t.value} (${t.label}, ${t.faixa})`).join(', ')}. null apaga.`),
  funcionarios_informados: z
    .number()
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe('Funcionários confirmados pelo time (ex.: LinkedIn); prevalece sobre a RAIS na tela Empresas. null volta a valer a RAIS.'),
  notes: z.string().max(4000).optional().describe('Observações sobre a empresa.'),
  client_id: uuid('client_id')
    .optional()
    .describe('Cliente da carteira (search_clients) — liga a empresa a ele. Só quando a empresa JÁ é cliente.'),
};

const camposDeContato = {
  contact_role: textoOpcional('Cargo do contato.'),
  contact_email: z.string().email('E-mail inválido').optional().describe('E-mail do contato.'),
  contact_phone: textoOpcional('Telefone ou WhatsApp do contato.'),
  linkedin_url: textoOpcional('LinkedIn do contato.'),
  instagram_url: textoOpcional('Instagram do contato: @perfil ou link.'),
  primary_channel: z.enum(CANAIS).optional().describe(`Canal principal: ${descrever(INTERACTION_CHANNELS)}.`),
  lever: z.enum(ALAVANCAS).optional().describe(`Alavanca / origem da lista: ${descrever(PROSPECT_LEVERS)}.`),
  responsavel: z.string().optional().describe('"eu", nome (ou parte) ou UUID de quem conduz. Padrão: eu.'),
  estimated_value: z.number().min(0).nullable().optional().describe('Valor estimado do negócio em R$, antes do orçamento. null apaga.'),
  observacoes: z.string().max(10000).optional().describe('Observações do contato (título do negócio, serviços, contexto).'),
};

/** Consulta a Receita traduzindo a falha para a frase que a pessoa lê. */
async function consultarReceita(cnpj: string) {
  try {
    return await lookupCnpj(cnpj);
  } catch (e) {
    if (e instanceof CnpjLookupError) throw new db.ProspeccaoError(e.message);
    throw e;
  }
}

/**
 * Empresa nova com CNPJ já sai com os dados da Receita e a rede de sócios. Falhar a consulta
 * não desfaz o cadastro: a empresa existe, e enrich_company_from_cnpj tenta de novo.
 */
async function enriquecerSePossivel(empresa: { id: string; cnpj: string | null }): Promise<string> {
  if (!empresa.cnpj) return '';
  try {
    await db.gravarReceita(empresa.id, await lookupCnpj(empresa.cnpj));
    return ' Dados da Receita e rede de sócios gravados (get_company mostra).';
  } catch {
    return ' ⚠️ Não foi possível consultar a Receita agora — tente enrich_company_from_cnpj.';
  }
}

/** A Receita escreve em maiúsculas; o contato fica como gente escreve o nome. */
function nomeProprio(nome: string): string {
  const minusculas = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  return nome
    .toLowerCase()
    .split(/\s+/)
    .map((parte, i) => (i > 0 && minusculas.has(parte) ? parte : parte.charAt(0).toUpperCase() + parte.slice(1)))
    .join(' ');
}

// ── Empresas ─────────────────────────────────────────────────────────────────

server.tool(
  'search_companies',
  'Busca empresas da Prospecção por parte do nome ou do CNPJ. Use SEMPRE antes de cadastrar empresa ou contato, para reaproveitar o cadastro existente. Sem termo, lista as empresas em ordem alfabética.',
  {
    termo: z.string().optional().describe('Parte do nome ou do CNPJ.'),
    limite: z.number().int().min(1).max(100).default(20),
  },
  executar(async ({ termo, limite }) => {
    const empresas = await db.buscarEmpresas(termo ?? '', limite);
    if (empresas.length === 0) return `Nenhuma empresa encontrada${termo ? ` para "${termo}"` : ''}.`;
    const contagem = await db.contarContatos(empresas.map((e) => e.id));
    const linhas = empresas.map((e) => fmt.empresaResumo(e, contagem.get(e.id) ?? 0));
    return [`**${empresas.length} empresa(s):**`, '', ...linhas].join('\n');
  }),
);

// ── BANT (US-0022) e IA pela assinatura do Claude (US-0024) ─────────────────
//
// A IA lê o BANT e PROPÕE evidências com a fonte; a pessoa aceita ou recusa na tela do Pulse.
// Nenhuma proposta conta no BANT antes do aceite (decisão de 19/11/2026).

const LETRAS = ['B', 'A', 'N', 'T'] as const;
const ESTADOS_PROPOSTOS = ['indicio', 'confirmado', 'nao_atende'] as const;

server.tool(
  'get_bant',
  'BANT de uma oportunidade (Budget, Authority, Need, Timing): o estado de cada letra com a evidência atual, a nota de 0 a 100, a meta da etapa, as propostas esperando decisão e as recusadas. Leia antes de propor evidências, para não repetir o que já existe nem o que foi recusado. Use com get_company (Receita, sócios, site, fomento) para o contexto da empresa.',
  { prospect_id: uuid('prospect_id') },
  executar(async ({ prospect_id }) => {
    const [oportunidade, evidencias] = await Promise.all([db.buscarContato(prospect_id), db.evidenciasBant(prospect_id)]);
    const bant = bantDaOportunidade(oportunidade, evidencias);
    return [`**${oportunidade.company?.name ?? oportunidade.contact_name}** · ${getProspectStageLabel(oportunidade.stage)}`, '', fmt.bantDaOportunidadeTexto(bant, evidencias)].join('\n');
  }),
);

server.tool(
  'propose_bant_evidence',
  'Propõe UMA evidência de BANT para a pessoa aceitar ou recusar no Pulse (a IA sugere, nunca decide). Use depois de um desk research (notícias, site, vagas, posts públicos) ou da leitura de notas e registros da oportunidade. Uma chamada por evidência, cada uma com a fonte (link, ou "registro de 20/11"). B = porte e verba; A = quem decide e como chegar; N = dor que resolvemos; T = por que agora. "confirmado" só quando o cliente disse (reunião, conversa, e-mail registrado); sinal público é "indicio"; sinal contra é "nao_atende". Não proponha dado pessoal que não seja profissional e ligado à empresa.',
  {
    prospect_id: uuid('prospect_id'),
    letra: z.enum(LETRAS).describe('B, A, N ou T.'),
    estado: z.enum(ESTADOS_PROPOSTOS).describe('indicio (sinal público), confirmado (o cliente disse) ou nao_atende (sinal contra).'),
    texto: z.string().trim().min(5).max(2000).describe('O que a evidência diz, em uma ou duas frases, em português.'),
    fonte: z.string().trim().min(3).max(500).describe('Link da fonte, ou a referência ("registro de 20/11", "reunião de 20/11").'),
  },
  executar(async ({ prospect_id, letra, estado, texto, fonte }) => {
    const oportunidade = await db.buscarContato(prospect_id);
    exigirEditavel(oportunidade);
    await db.proporEvidenciaBant({ prospect_id, letra, estado, texto, fonte });
    return `💡 Proposta de ${letra} → ${rotuloDoEstado(estado)} registrada em ${oportunidade.company?.name ?? oportunidade.contact_name}. Ela só conta no BANT depois que alguém aceitar na aba "Estudo da conta" da oportunidade.`;
  }),
);

server.tool(
  'get_company',
  'Detalhes de uma empresa da Prospecção: cadastro, dados da Receita (regime tributário/Lei do Bem, porte, situação), a rede de sócios com LinkedIn/Instagram/telefone já descobertos e os contatos (inclusive encerrados).',
  { company_id: uuid('company_id') },
  executar(async ({ company_id }) => {
    const [empresa, contatos, pessoas] = await Promise.all([
      db.buscarEmpresa(company_id),
      db.listarContatos({ companyId: company_id, incluirEncerrados: true, limite: 200 }),
      db.nomesDasPessoas(),
    ]);
    const lista = contatos.length ? contatos.map((p) => fmt.contatoResumo(p, pessoas)) : ['Nenhum contato ainda.'];
    const socios = await db.sociosDaEmpresa(company_id);
    const receita = fmt.receitaDaEmpresa(empresa);
    const extras = [fmt.fitDaEmpresa(empresa), fmt.fomentoDaEmpresa(empresa)].filter((t): t is string => !!t);
    return [
      fmt.empresaCompleta(empresa),
      ...(receita ? ['', receita] : []),
      ...extras.flatMap((t) => ['', t]),
      '',
      fmt.redeDaEmpresa(socios),
      '',
      `**Contatos (${contatos.length}):**`,
      ...lista,
    ].join('\n');
  }),
);

server.tool(
  'create_company',
  'Cadastra uma empresa na Prospecção. Rode search_companies antes: CNPJ e LinkedIn são únicos por organização e o banco recusa duplicata. Empresa fria NÃO é cliente — não entra na carteira.',
  { name: z.string().min(1).max(160).describe('Nome da empresa.'), ...camposDeEmpresa },
  executar(async (campos) => {
    exigirCnpjValido(campos.cnpj);
    const homonimas = await db.empresasComMesmoNome(campos.name);
    const empresa = await db.criarEmpresa(campos);
    const receita = await enriquecerSePossivel(empresa);
    const aviso = homonimas.length
      ? `\n\n⚠️ Já existia ${homonimas.length} empresa(s) com o mesmo nome — confira se não é duplicata:\n${homonimas.map((e) => fmt.empresaResumo(e)).join('\n')}`
      : '';
    return `✅ Empresa cadastrada.${receita}\n\n${fmt.empresaCompleta(empresa)}${aviso}`;
  }),
);

server.tool(
  'update_company',
  'Atualiza dados de uma empresa da Prospecção. Os campos valem para TODOS os contatos dela. Envie só o que muda; string vazia apaga o campo.',
  { company_id: uuid('company_id'), name: z.string().min(1).max(160).optional(), ...camposDeEmpresa },
  executar(async ({ company_id, ...campos }) => {
    exigirCnpjValido(campos.cnpj);
    const empresa = await db.atualizarEmpresa(company_id, campos as CompanyFields);
    return `✅ Empresa atualizada.\n\n${fmt.empresaCompleta(empresa)}`;
  }),
);

server.tool(
  'search_clients',
  'Busca clientes da carteira (tela Clientes) por nome, nome fantasia ou CNPJ. Use quando a empresa do contato já é cliente: passe o client_id em create_company ou create_contact_with_company para ligar as duas. Mostra se o cliente já tem empresa na Prospecção — nesse caso use o company_id dela, em vez de cadastrar outra.',
  {
    termo: z.string().optional().describe('Parte do nome ou do CNPJ.'),
    limite: z.number().int().min(1).max(50).default(10),
  },
  executar(async ({ termo, limite }) => {
    const clientes = await db.buscarClientes(termo ?? '', limite);
    if (clientes.length === 0) {
      return `Nenhum cliente encontrado${termo ? ` para "${termo}"` : ''} (ou sem permissão para ver a carteira). Se for CNPJ, lookup_cnpj consulta a Receita.`;
    }
    return [`**${clientes.length} cliente(s):**`, '', ...clientes.map(fmt.clienteResumo)].join('\n');
  }),
);

server.tool(
  'lookup_cnpj',
  'Consulta um CNPJ na base pública da Receita (BrasilAPI): razão social, nome fantasia, regime tributário por ano (Lei do Bem só no Lucro Real), porte, situação, abertura, capital social, CNAE, contatos de cadastro e sócios/representantes. Não cadastra nada: depois de conferir, use check_company_duplicates e create_company (ou create_contact_with_company) com o CNPJ — o cadastro grava esses dados sozinho. Para empresa já cadastrada, use enrich_company_from_cnpj.',
  { cnpj: z.string().describe('CNPJ com ou sem máscara (14 dígitos).') },
  executar(async ({ cnpj }) => {
    exigirCnpjValido(cnpj);
    return fmt.dadosDoCnpj(await consultarReceita(cnpj));
  }),
);

server.tool(
  'enrich_company_from_cnpj',
  'Consulta a Receita pelo CNPJ de uma empresa JÁ cadastrada e grava tudo nela: regime tributário, porte, situação, abertura, capital, CNAEs, endereço e a rede de sócios (reconsultar atualiza sem duplicar e sem apagar LinkedIn/telefone já colados). Sem CNPJ na empresa, envie `cnpj`.',
  {
    company_id: uuid('company_id'),
    cnpj: textoOpcional('CNPJ, se a empresa ainda não tem um cadastrado.'),
  },
  executar(async ({ company_id, cnpj }) => {
    exigirCnpjValido(cnpj);
    const empresa = await db.buscarEmpresa(company_id);
    const alvo = empresa.cnpj ?? cnpj;
    if (!alvo) throw new db.ProspeccaoError('A empresa não tem CNPJ cadastrado — envie `cnpj`.');
    await db.gravarReceita(company_id, await consultarReceita(alvo));
    const [depois, socios] = await Promise.all([db.buscarEmpresa(company_id), db.sociosDaEmpresa(company_id)]);
    return ['✅ Dados da Receita gravados.', '', fmt.receitaDaEmpresa(depois) ?? '', '', fmt.redeDaEmpresa(socios)].join('\n');
  }),
);

server.tool(
  'update_company_partner',
  'Registra o que o time descobriu de um sócio da empresa: LinkedIn, Instagram e telefone. Não há busca automática de redes (sem fonte pública, e raspagem viola os termos do LinkedIn) — só grave o que a pessoa confirmou. String vazia apaga o campo.',
  {
    partner_id: uuid('partner_id'),
    linkedin_url: textoOpcional('Perfil do sócio no LinkedIn.'),
    instagram_url: textoOpcional('Instagram do sócio: @perfil ou link.'),
    telefone: z.string().max(40).optional().describe('Telefone do sócio.'),
  },
  executar(async ({ partner_id, ...campos }) => {
    const socio = await db.atualizarSocio(partner_id, campos);
    return `✅ Sócio atualizado.\n\n${fmt.redeDaEmpresa([socio])}`;
  }),
);

server.tool(
  'promote_partner_to_contact',
  'Transforma um sócio da rede da empresa em contato da Prospecção ("Virar contato" da tela): entra em "A abordar", com cargo, LinkedIn, Instagram e telefone do sócio. Use só quando a pessoa decidir abordar esse sócio.',
  {
    partner_id: uuid('partner_id'),
    responsavel: z.string().optional().describe('"eu", nome (ou parte) ou UUID de quem conduz. Padrão: eu.'),
  },
  executar(async ({ partner_id, responsavel }) => {
    const socio = (await db.sociosPorId(partner_id));
    if (socio.prospect_id) {
      return `ℹ️ ${socio.nome} já é contato — ID \`${socio.prospect_id}\`. Use get_contact.`;
    }
    const ownerId = await resolverOpcional(responsavel);
    const contato = await db.criarContato(socio.company_id, {
      contact_name: nomeProprio(socio.nome),
      contact_role: socio.qualificacao,
      contact_phone: socio.telefone,
      linkedin_url: socio.linkedin_url,
      instagram_url: socio.instagram_url,
      primary_channel: socio.linkedin_url ? 'linkedin' : 'email',
      ...(ownerId ? { owner_id: ownerId } : {}),
    });
    await db.atualizarSocio(socio.id, { prospect_id: contato.id });
    return `✅ ${contato.contact_name} entrou em "A abordar".\n\n${fmt.contatoCompleto(contato, await db.nomesDasPessoas())}`;
  }),
);

server.tool(
  'check_company_duplicates',
  'Confere se a empresa já está na Prospecção ANTES de cadastrar: por CNPJ, LinkedIn da empresa e nome idêntico (para parte do nome, use search_companies). Diz também se a empresa pode ser abordada agora, pela mesma regra da tela Empresas — basta um contato de "Respondeu" em diante para a conta inteira ficar em "Não abordar".',
  {
    nome: z.string().max(160).optional().describe('Nome completo da empresa.'),
    cnpj: textoOpcional('CNPJ com ou sem máscara.'),
    linkedin_url: textoOpcional('LinkedIn da empresa.'),
  },
  executar(async (busca) => {
    if (!busca.nome && !busca.cnpj && !busca.linkedin_url) {
      throw new db.ProspeccaoError('Informe ao menos nome, CNPJ ou LinkedIn da empresa.');
    }
    exigirCnpjValido(busca.cnpj);
    const { fortes, porNome } = await dup.candidatas(busca);
    const todas = [...fortes, ...porNome];
    if (todas.length === 0) return 'Nenhuma empresa cadastrada corresponde a esses dados — pode cadastrar sem duplicar.';
    const linhas = await Promise.all(todas.map(linhaDeCandidata));
    return [`**${todas.length} empresa(s) já cadastrada(s) com esses dados:**`, '', ...linhas].join('\n');
  }),
);

async function linhaDeCandidata({ empresa, criterio }: CompanyMatch): Promise<string> {
  const { status, contatos } = await dup.situacaoDe(empresa);
  return `${fmt.empresaResumo(empresa, contatos.length)}\n  Bateu por: ${criterio} · ${fmt.situacao(status)}`;
}

// ── Opções válidas ───────────────────────────────────────────────────────────

/** Como cada desfecho é alcançado — as etapas de trabalho derivam de `isManualStage`. */
const COMO_SE_ENCERRA: Partial<Record<ProspectStage, string>> = {
  ganho: 'mark_contact_won, só de Proposta: aceita o orçamento enviado (com mais de um, o orcamento_id escolhido pela pessoa), leva o valor dele e cria o projeto em Planejamento com o GP, as datas das parcelas e o CNPJ de faturamento (ou pendente) confirmados pela pessoa; undo_contact_win volta a Proposta',
  descartado: 'discard_contact, com motivo; reopen_contact reabre em "A abordar"',
  sem_resposta: 'etapa antiga — desde 28/09/2026 a cadência esgotada continua em "Em cadência"',
  convertido: 'etapa antiga — a conversão em Oportunidade saiu em 28/09/2026',
};

/** Etapas de trabalho com caminho próprio além do move_contact_stage. */
const COMO_SE_CHEGA: Partial<Record<ProspectStage, string>> = {
  proposta: 'ao enviar o orçamento ao cliente, ou com move_contact_stage (com o orçamento em Rascunho, confirme o envio com a pessoa e use orcamento_enviado=true; sem orçamento, não entra). De Proposta só se sai para Ganho ou Perda',
};

const comoSeChega = (etapa: ProspectStage) =>
  COMO_SE_CHEGA[etapa] ?? (isManualStage(etapa) ? 'à mão, com move_contact_stage' : 'só registrando atividade (register_activity)');

function secaoDeEtapas(): string[] {
  return [
    '**Etapas do quadro (em ordem):**',
    ...PROSPECT_FUNNEL_STAGES.map((e) => `- \`${e}\` — ${getProspectStageLabel(e)}: ${comoSeChega(e)}`),
    '',
    '**Desfechos (e etapas antigas, que não recebem mais ninguém):**',
    ...PROSPECT_TERMINAL_STAGES.map((e) => `- \`${e}\` — ${getProspectStageLabel(e)}: ${COMO_SE_ENCERRA[e] ?? ''}`),
  ];
}

const secaoDeLista = (titulo: string, lista: ReadonlyArray<{ value: string; label: string }>) => [
  `**${titulo}:**`,
  ...lista.map((i) => `- \`${i.value}\` — ${i.label}`),
];

function secaoDePessoas(pessoas: Map<string, string>): string[] {
  const ordenadas = [...pessoas.entries()].sort(([, a], [, b]) => a.localeCompare(b, 'pt-BR'));
  return [
    '**Responsáveis** (aceita "eu", nome ou ID):',
    ...ordenadas.map(([id, nome]) => `- ${nome} — \`${id}\``),
  ];
}

server.tool(
  'list_prospecting_options',
  'Valores válidos da Prospecção, com id e rótulo: etapas (e como se chega a cada uma, inclusive Ganho e Perda), canais, alavancas, motivos de perda, períodos das métricas, responsáveis e os serviços ativos do catálogo (servico_id, para qualificar). Consulte antes de cadastrar ou mover, para nunca chutar valor. A empresa se segmenta pelo tipo de conta (lista fechada) e pela distância de Formiga; Anel e Tier não existem mais.',
  {},
  executar(async () => {
    const [pessoas, servicos] = await Promise.all([db.nomesDasPessoas(), db.servicosAtivos()]);
    return [
      ...secaoDeEtapas(),
      '',
      ...secaoDeLista('Canais (canal principal e atividade)', INTERACTION_CHANNELS),
      '',
      ...secaoDeLista('Alavancas / origem da lista', PROSPECT_LEVERS),
      '',
      ...secaoDeLista('Motivos de perda', PROSPECT_DISCARD_REASONS),
      '',
      ...secaoDeLista('Períodos das métricas', PERIOD_PRESET_OPTIONS),
      '',
      ...secaoDePessoas(pessoas),
      '',
      ...fmt.servicosParaQualificar(servicos),
    ].join('\n');
  }),
);

// ── Contatos ─────────────────────────────────────────────────────────────────

server.tool(
  'list_contacts',
  `Lista contatos da Prospecção. Por padrão, só o trabalho em aberto (etapas antes do desfecho). Etapas: ${rotuloDasEtapas(ETAPAS)}.`,
  {
    empresa: z.string().optional().describe('Parte do nome da empresa.'),
    contato: z.string().optional().describe('Parte do nome do contato.'),
    etapa: z.enum(ETAPAS).optional(),
    incluir_encerrados: z.boolean().default(false).describe('Inclui Ganho e Perda (e as etapas antigas Sem resposta e Convertido).'),
    responsavel: z.string().optional().describe('"eu", nome (ou parte) ou UUID do responsável.'),
    alavanca: z.enum(ALAVANCAS).optional(),
    limite: z.number().int().min(1).max(200).default(50),
  },
  executar(async ({ empresa, contato, etapa, incluir_encerrados, responsavel, alavanca, limite }) => {
    const [contatos, pessoas] = await Promise.all([
      db.listarContatos({
        empresa,
        contato,
        etapa: etapa as ProspectStage | undefined,
        incluirEncerrados: incluir_encerrados,
        responsavelId: await resolverOpcional(responsavel),
        alavanca,
        limite,
      }),
      db.nomesDasPessoas(),
    ]);
    if (contatos.length === 0) return 'Nenhum contato encontrado com esses filtros.';
    return [`**${contatos.length} contato(s):**`, '', ...contatos.map((p) => fmt.contatoResumo(p, pessoas))].join('\n');
  }),
);

server.tool(
  'my_agenda',
  'O que tenho para fazer até uma data: as TAREFAS pendentes — compromissos assumidos, o único aviso de vencimento do quadro desde 28/09/2026 — e os toques sugeridos pela cadência. Padrão: minhas, até hoje, mais atrasadas primeiro.',
  {
    ate: dataISO.optional().describe('Data limite (AAAA-MM-DD). Padrão: hoje.'),
    responsavel: z.string().default('eu').describe('"eu", nome ou UUID. Padrão: eu.'),
  },
  executar(async ({ ate, responsavel }) => {
    const limite = ate ?? toISODate(new Date());
    const ownerId = await db.resolverPessoa(responsavel);
    const [tarefas, contatos, pessoas] = await Promise.all([
      db.tarefasPendentesDe(ownerId, limite, 200),
      db.listarContatos({ responsavelId: ownerId, vencendoAte: limite, limite: 200 }),
      db.nomesDasPessoas(),
    ]);
    if (tarefas.length === 0 && contatos.length === 0) return `Nada vencendo até ${fmt.data(limite)}. Dia encerrado. ✅`;
    return [
      ...secaoDaAgenda(`Tarefas com prazo até ${fmt.data(limite)}`, tarefas.map((t) => tarefaComContato(t, pessoas))),
      '',
      ...secaoDaAgenda(
        `Toques sugeridos pela cadência até ${fmt.data(limite)}`,
        contatos.map((p) => fmt.contatoResumo(p, pessoas)),
      ),
    ].join('\n');
  }),
);

const secaoDaAgenda = (titulo: string, linhas: string[]) =>
  linhas.length ? [`**${titulo} (${linhas.length}):**`, '', ...linhas] : [`${titulo}: nada.`];

server.tool(
  'get_contact',
  'Ficha completa de um contato da Prospecção (dados, empresa, etapa, próxima data), o orçamento e o projeto vinculados (só leitura — criar orçamento e projeto é pela tela) e as últimas atividades.',
  {
    prospect_id: uuid('prospect_id'),
    atividades: z.number().int().min(0).max(100).default(20).describe('Quantas atividades recentes trazer.'),
  },
  executar(async ({ prospect_id, atividades }) => {
    const [contato, historico, pessoas, negocio] = await Promise.all([
      db.buscarContato(prospect_id),
      db.atividadesDoContato(prospect_id, atividades),
      db.nomesDasPessoas(),
      db.negocioDoContato(prospect_id),
    ]);
    const linhas = historico.length ? historico.map(fmt.atividade) : ['Nenhuma atividade registrada.'];
    return [
      fmt.contatoCompleto(contato, pessoas),
      '',
      fmt.negocio(contato, negocio),
      '',
      `**Atividades (${contato.activity_count}):**`,
      ...linhas,
    ].join('\n');
  }),
);

server.tool(
  'create_contact',
  'Cadastra um contato na Prospecção, ligado a uma empresa já existente (use search_companies ou create_company antes). Entra na etapa "A abordar", com a próxima atividade para hoje.',
  {
    company_id: uuid('company_id'),
    contact_name: z.string().min(2).max(160).describe('Nome do contato.'),
    ...camposDeContato,
  },
  executar(async ({ company_id, responsavel, ...campos }) => {
    const ownerId = await resolverOpcional(responsavel);
    const contato = await db.criarContato(company_id, { ...campos, ...(ownerId ? { owner_id: ownerId } : {}) });
    const pessoas = await db.nomesDasPessoas();
    return `✅ Contato cadastrado.\n\n${fmt.contatoCompleto(contato, pessoas)}`;
  }),
);

/** O que aconteceu com a empresa, dito de forma que a pessoa confira sem abrir o Pulse. */
const ORIGEM_DA_EMPRESA: Record<CompanyTarget['origem'], (a: CompanyTarget) => string> = {
  informada: (a) => `Empresa: **${a.empresa.name}** — ID: \`${a.empresa.id}\``,
  reaproveitada: (a) =>
    `♻️ Empresa já cadastrada, reaproveitada (bateu por ${a.criterio}) — nada foi duplicado: **${a.empresa.name}** — ID: \`${a.empresa.id}\``,
  criada: (a) => `🆕 Empresa nova cadastrada: **${a.empresa.name}** — ID: \`${a.empresa.id}\``,
};

server.tool(
  'create_contact_with_company',
  'Cadastra um contato na Prospecção, com a empresa. Verifique duplicidade com check_company_duplicates/list_contacts antes de criar. Aceita company_id de empresa existente OU os dados de uma empresa nova em `empresa`: com empresa nova, reaproveita a já cadastrada com o mesmo CNPJ, LinkedIn ou nome (quando nada os diferencia) em vez de duplicar. Também não duplica contato — mesmo nome ou e-mail na mesma empresa devolve o existente. Entra em "A abordar", com a próxima atividade para hoje, igual à tela.',
  {
    company_id: uuid('company_id').optional().describe('Empresa já cadastrada. Não envie junto com `empresa`.'),
    empresa: z
      .object({ name: z.string().min(1).max(160).describe('Nome da empresa.'), ...camposDeEmpresa })
      .optional()
      .describe('Dados da empresa nova. Não envie junto com company_id.'),
    contact_name: z.string().min(2).max(160).describe('Nome do contato.'),
    ...camposDeContato,
  },
  executar(async ({ company_id, empresa, responsavel, ...contato }) => {
    exigirCnpjValido(empresa?.cnpj);
    // Responsável antes da empresa: nome ambíguo não pode deixar empresa criada sem contato.
    const ownerId = await resolverOpcional(responsavel);
    const alvo = await dup.resolverEmpresa(company_id, empresa as (CompanyFields & { name: string }) | undefined);
    const notaReceita = alvo.origem === 'criada' ? await enriquecerSePossivel(alvo.empresa) : '';
    const [{ status, contatos }, pessoas] = await Promise.all([dup.situacaoDe(alvo.empresa), db.nomesDasPessoas()]);
    const cabecalho = [
      ORIGEM_DA_EMPRESA[alvo.origem](alvo) + notaReceita,
      ...(contatos.length ? [fmt.situacao(status)] : []),
    ];

    const repetido = dup.contatoRepetido(contatos, contato.contact_name, contato.contact_email);
    if (repetido) {
      return [
        ...cabecalho,
        '',
        `⚠️ Contato NÃO criado: ${repetido.contact_name} já está cadastrado nesta empresa. Para mudar dados, use update_contact.`,
        '',
        fmt.contatoCompleto(repetido, pessoas),
      ].join('\n');
    }
    const criado = await db.criarContato(alvo.empresa.id, { ...contato, ...(ownerId ? { owner_id: ownerId } : {}) });
    return ['✅ Contato cadastrado em "A abordar".', ...cabecalho, '', fmt.contatoCompleto(criado, pessoas)].join('\n');
  }),
);

server.tool(
  'update_contact',
  'Atualiza dados de um contato da Prospecção (não muda etapa — para isso, move_contact_stage). Envie só o que muda; string vazia apaga o campo.',
  {
    prospect_id: uuid('prospect_id'),
    contact_name: z.string().min(2).max(160).optional(),
    ...camposDeContato,
  },
  executar(async ({ prospect_id, responsavel, ...campos }) => {
    exigirEditavel(await db.buscarContato(prospect_id));
    const ownerId = await resolverOpcional(responsavel);
    const mudancas: ContactFields = { ...campos, ...(ownerId ? { owner_id: ownerId } : {}) };
    const contato = await db.atualizarContato(prospect_id, mudancas);
    return `✅ Contato atualizado.\n\n${fmt.contatoCompleto(contato, await db.nomesDasPessoas())}`;
  }),
);

// ── Atividades e etapas ──────────────────────────────────────────────────────

server.tool(
  'register_activity',
  'Registra uma atividade (toque) com um contato. O relato é obrigatório, como na tela. O banco conta o toque, agenda a próxima data pela cadência e move a etapa: com houve_resposta=true o contato vai para "Respondeu". Esgotada a cadência sem resposta, o contato continua em "Em cadência", sem próxima data — registrar a perda (discard_contact, motivo sem_resposta) é decisão da pessoa.',
  {
    prospect_id: uuid('prospect_id'),
    relato: z.string().trim().min(1, 'Descreva o que aconteceu.').max(20000).describe('O que aconteceu.'),
    canal: z.enum(CANAIS).optional().describe(`Canal: ${descrever(INTERACTION_CHANNELS)}. Padrão: canal principal do contato.`),
    houve_resposta: z.boolean().default(false).describe('true só se a pessoa respondeu de fato.'),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Data da atividade (AAAA-MM-DD). Padrão: hoje. Não pode ser futura.'),
  },
  executar(async ({ prospect_id, relato, canal, houve_resposta, data }) => {
    exigirPassado(data, 'da atividade');
    const antes = await db.buscarContato(prospect_id);
    exigirEditavel(antes);
    const registro = await db.registrarAtividade({
      prospectId: prospect_id,
      channel: canal ?? antes.primary_channel,
      notes: relato,
      gotResponse: houve_resposta,
      activityDate: data,
    });
    const depois = await db.buscarContato(prospect_id); // harness-ok: releitura depois do trigger mover etapa/próxima data
    return resumoDaAtividade(registro.sequence_no, antes, depois);
  }),
);

function resumoDaAtividade(numero: number, antes: ProspectWithCompany, depois: ProspectWithCompany): string {
  const etapa =
    antes.stage === depois.stage
      ? `Etapa: ${getProspectStageLabel(depois.stage)}`
      : `Etapa: ${getProspectStageLabel(antes.stage)} → **${getProspectStageLabel(depois.stage)}**`;
  const proxima = depois.next_activity_on ? `Próxima atividade: ${fmt.data(depois.next_activity_on)}` : 'Sem próxima atividade agendada.';
  return [`✅ Atividade nº ${numero} registrada para ${depois.contact_name}.`, etapa, proxima].join('\n');
}

const ETAPA_REUNIAO_FEITA: ProspectStage = 'reuniao_feita';
const ETAPA_GANHO: ProspectStage = 'ganho';
const ETAPA_PERDA: ProspectStage = 'descartado';
/** Perda, e o "Sem resposta" das linhas antigas: os dois reabrem em "A abordar", como na tela. */
const REABRE = new Set<ProspectStage>(['descartado', 'sem_resposta']);

server.tool(
  'move_contact_stage',
  `Move um contato para uma etapa conduzida à mão: ${rotuloDasEtapas(ETAPAS_MANUAIS)}. "Em cadência" e "Respondeu" NÃO se alcançam aqui — só registrando atividade (register_activity). Ganho e Perda têm ferramenta própria: mark_contact_won e discard_contact. Envie \`data\` quando o fato foi em outro dia (a reunião foi ontem): é ela que conta nas métricas. Para "reuniao_feita", envie relato_reuniao para registrar como foi (vira atividade com resposta, na mesma data). Para "qualificado" (e para "proposta", se ela ainda não tem serviço), envie servico_id (serviço ativo de list_prospecting_options): sem serviço, o banco recusa. De "Proposta" não há volta: só Ganho (mark_contact_won) ou Perda (discard_contact).`,
  {
    prospect_id: uuid('prospect_id'),
    etapa: z.enum(ETAPAS_MANUAIS),
    servico_id: uuid('servico_id').optional().describe('O serviço da Oportunidade (list_prospecting_options). Obrigatório para ir a "qualificado" ou "proposta" se ela ainda não tem.'),
    data: dataISO.optional().describe('Dia em que aconteceu (AAAA-MM-DD). Padrão: hoje. Não pode ser futura.'),
    relato_reuniao: z.string().trim().max(20000).optional().describe('Só para reuniao_feita: como foi a reunião.'),
    formato_reuniao: z.enum(CANAIS).default('video_call').describe('Só para reuniao_feita: formato da reunião.'),
    orcamento_enviado: z
      .boolean()
      .default(false)
      .describe('Só para proposta: true quando a PESSOA confirmou que o orçamento em Rascunho já foi enviado ao cliente (ele vira Enviado). Nunca presuma.'),
  },
  executar(async ({ prospect_id, etapa, servico_id, data, relato_reuniao, formato_reuniao, orcamento_enviado }) => {
    if (!isManualStage(etapa)) throw new db.ProspeccaoError('Etapa não pode ser definida à mão.');
    exigirPassado(data, 'da etapa');
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    exigirAberto(contato);
    exigirSaidaDaProposta(contato.contact_name, contato.stage, etapa);
    if (contato.stage === etapa) return `${contato.contact_name} já está em "${getProspectStageLabel(etapa)}".`;
    if (etapa === ETAPA_PROPOSTA) return moverParaProposta(contato, orcamento_enviado, data, servico_id);
    if (etapa === ETAPA_QUALIFICADA) await exigirBantParaQualificar(contato);
    const comRelato = etapa === ETAPA_REUNIAO_FEITA && !!relato_reuniao;
    if (comRelato) {
      await db.registrarAtividade({ prospectId: prospect_id, channel: formato_reuniao, notes: relato_reuniao, gotResponse: true, activityDate: data });
    }
    await db.moverEtapa(prospect_id, etapa, data, servico_id);
    return resumoDaMudanca(contato, etapa, data, comRelato ? ' Relato registrado na linha do tempo.' : '');
  }),
);

function resumoDaMudanca(p: ProspectWithCompany, etapa: ProspectStage, data: string | undefined, extra: string): string {
  const quando = data ? ` em ${fmt.data(data)}` : '';
  return `✅ ${p.contact_name}: ${getProspectStageLabel(p.stage)} → **${getProspectStageLabel(etapa)}**${quando}.${extra}`;
}

const ETAPA_PROPOSTA: ProspectStage = 'proposta';

/** Proposta: com o Enviado, move; com só o Rascunho, só com a confirmação da pessoa (US-0092). */
async function moverParaProposta(p: ProspectWithCompany, orcamentoEnviado: boolean, data?: string, servicoId?: string): Promise<string> {
  const frase = await levarParaProposta(p.id, orcamentoEnviado, data, servicoId);
  const depois = await db.buscarContato(p.id);
  if (depois.stage !== ETAPA_PROPOSTA) return frase ?? `${p.contact_name} continua em "${getProspectStageLabel(depois.stage)}".`;
  return resumoDaMudanca(p, ETAPA_PROPOSTA, data, frase ? ` ${frase}` : '');
}

const ETAPA_QUALIFICADA: ProspectStage = 'qualificado';

/**
 * A mesma regra da tela (US-0022): nota 75 e nenhum "Não atende" para entrar em Oportunidade
 * qualificada. Voltar de um desfecho é correção e não passa pela regra; de Proposta não há volta (US-0092).
 */
async function exigirBantParaQualificar(p: ProspectWithCompany): Promise<void> {
  if (qualificarDispensaBant(p.stage)) return;
  const falta = oQueFaltaParaQualificar(bantDaOportunidade(p, await db.evidenciasBant(p.id)));
  if (falta) throw new db.ProspeccaoError(`${p.contact_name} ainda não pode ir para Oportunidade qualificada. ${falta} Veja o BANT com get_bant.`);
}

function exigirAberto(p: ProspectWithCompany): void {
  if (!isProspectClosed(p.stage)) return;
  exigirSaidaDoGanho(p.contact_name, p.stage);
  throw new db.ProspeccaoError(`${p.contact_name} está em ${getProspectStageLabel(p.stage)}. Reabra com reopen_contact antes de mover.`);
}

// ── Desfecho: Ganho e Perda ──────────────────────────────────────────────────
//
// As regras moram nos gatilhos do banco: Ganho só de Proposta, aceitando o orçamento enviado e com
// o valor dele (`prospects_ganho_pelo_orcamento`, US-0092); entrar no desfecho carimba a data e fecha
// o card, sair dele o limpa (`prospects_outcome_rules`); Perda recusa o orçamento enviado. As
// checagens abaixo só adiantam a frase certa — quem recusa de verdade é o banco.

const parcelaConfirmada = z.object({
  vencimento: dataISO.describe('Vencimento da parcela (AAAA-MM-DD).'),
  emissao: dataISO.describe('Emissão da NF da parcela (AAAA-MM-DD), até o vencimento.'),
});

/** As respostas que o projeto do Ganho pede à pessoa (US-0093), as mesmas da tela. */
const camposDoProjeto = {
  gp_id: uuid('gp_id').optional().describe('O GP do projeto, escolhido pela pessoa entre os que a resposta sem ele lista.'),
  parcelas: z
    .array(parcelaConfirmada)
    .max(120)
    .optional()
    .describe('As datas confirmadas pela pessoa, uma por parcela do orçamento, na ordem. Orçamento por hora ou sem parcela fixa: não envie.'),
  cnpj_de_faturamento: z.string().max(20).optional().describe('O CNPJ de faturamento confirmado pela pessoa (o sugerido ou outro), com ou sem máscara.'),
  cnpj_pendente: z
    .boolean()
    .optional()
    .describe('true quando a pessoa ainda não sabe o CNPJ: fica o da matriz do cliente, sem confirmação, com o aviso no sino; a primeira NF não sai sem ele.'),
};

server.tool(
  'mark_contact_won',
  'Registra o Ganho: fechamos negócio, o cliente aceitou o orçamento enviado — e cria o projeto em Planejamento com tudo herdado do orçamento, num passo só, como a tela. Só de "Proposta" e com o orçamento enviado ao cliente — sem ele (sem orçamento, ou só Rascunho) não há Ganho, e o banco recusa. O Ganho aceita o orçamento no mesmo passo e leva o valor dele; os outros orçamentos enviados viram Recusado ("outra versão aceita"). Com mais de um orçamento enviado, orcamento_id é obrigatório: pergunte à pessoa qual o cliente aceitou (a resposta sem ele lista os enviados). O Ganho novo pede três respostas da pessoa: o GP (gp_id), a confirmação das datas das parcelas (parcelas) e o CNPJ de faturamento (cnpj_de_faturamento) ou cnpj_pendente=true. Faltando alguma, NADA é gravado: a resposta traz as parcelas com as datas sugeridas, os GPs possíveis e o CNPJ sugerido — pergunte à pessoa e chame de novo. Nunca presuma as respostas. Do Ganho só se sai por undo_contact_win ou discard_contact. A data é obrigatória (padrão: hoje; não pode ser futura). Chamar de novo em quem já está em Ganho corrige data e valor — o que não for enviado fica como está — e não mexe no projeto. Quem ainda não tem serviço precisa de servico_id (list_prospecting_options): sem ele, o banco recusa.',
  {
    prospect_id: uuid('prospect_id'),
    orcamento_id: uuid('orcamento_id').optional().describe('O orçamento que o cliente aceitou. Obrigatório com mais de um orçamento enviado.'),
    servico_id: uuid('servico_id').optional().describe('O serviço da Oportunidade, se ela ainda não tem (list_prospecting_options).'),
    data: dataISO.optional().describe('Dia do fechamento (AAAA-MM-DD). Padrão: hoje.'),
    valor: z
      .number()
      .min(0, 'O valor não pode ser negativo.')
      .optional()
      .describe('Só para corrigir um Ganho já registrado: o valor vendido, em reais. O Ganho novo leva o valor do orçamento enviado.'),
    ...camposDoProjeto,
  },
  executar(async ({ prospect_id, servico_id, data, valor, orcamento_id, gp_id, parcelas, cnpj_de_faturamento, cnpj_pendente }) => {
    exigirPassado(data, 'do ganho');
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    return registrarGanho(contato, {
      data,
      valor,
      orcamentoId: orcamento_id,
      servicoId: servico_id,
      gpId: gp_id,
      parcelas: parcelas as ParcelaConfirmada[] | undefined,
      cnpjDeFaturamento: cnpj_de_faturamento,
      cnpjPendente: cnpj_pendente,
    });
  }),
);

server.tool(
  'create_project_from_win',
  'Cria o projeto em Planejamento de um Ganho já registrado que ficou sem projeto (registrado antes de o Ganho criar o projeto), com o orçamento aceito e tudo herdado dele — a mesma função do banco da tela. Pede as mesmas três respostas do mark_contact_won: GP (gp_id), datas das parcelas (parcelas) e CNPJ de faturamento (cnpj_de_faturamento) ou cnpj_pendente=true. Faltando alguma, nada é gravado e a resposta traz o que perguntar à pessoa. Se o projeto do Ganho já existe, o banco recusa.',
  { prospect_id: uuid('prospect_id'), ...camposDoProjeto },
  executar(async ({ prospect_id, gp_id, parcelas, cnpj_de_faturamento, cnpj_pendente }) => {
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    return criarProjetoDoGanho(contato, {
      gpId: gp_id,
      parcelas: parcelas as ParcelaConfirmada[] | undefined,
      cnpjDeFaturamento: cnpj_de_faturamento,
      cnpjPendente: cnpj_pendente,
    });
  }),
);

server.tool(
  'undo_contact_win',
  'Desfaz o Ganho, como o "Desfazer ganho" da tela: a Oportunidade volta para Proposta, o orçamento aceito volta a Enviado, e a data e o valor da venda são apagados. O Ganho antigo sem orçamento volta para "Oportunidade qualificada".',
  { prospect_id: uuid('prospect_id') },
  executar(async ({ prospect_id }) => {
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    if (contato.stage !== ETAPA_GANHO) {
      return `${contato.contact_name} não está em Ganho (${getProspectStageLabel(contato.stage)}) — nada a desfazer.`;
    }
    const etapa = await db.desfazerGanho(prospect_id);
    const orcamento = etapa === ETAPA_PROPOSTA ? ' O orçamento aceito voltou a Enviado.' : '';
    return `✅ Ganho de ${contato.contact_name} desfeito — de volta em "${getProspectStageLabel(etapa)}". Data e valor da venda foram apagados.${orcamento}`;
  }),
);

server.tool(
  'discard_contact',
  `Registra a Perda de um contato — vale de qualquer etapa, inclusive de Ganho. O motivo é obrigatório e de lista fechada: ${descrever(PROSPECT_DISCARD_REASONS)}. Cadência esgotada sem resposta é perda com motivo sem_resposta. O orçamento enviado ao cliente (em Proposta) vira Recusado, com o mesmo motivo.`,
  { prospect_id: uuid('prospect_id'), motivo: z.enum(MOTIVOS) },
  executar(async ({ prospect_id, motivo }) => {
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    if (contato.stage === ETAPA_PERDA) {
      return `${contato.contact_name} já está em Perda (motivo: ${getDiscardReasonLabel(contato.discard_reason ?? '')}).`;
    }
    await db.descartar(prospect_id, motivo);
    const recusado = contato.stage === ETAPA_PROPOSTA ? ' O orçamento enviado foi recusado com o mesmo motivo.' : '';
    return `✅ ${contato.contact_name}: ${getProspectStageLabel(contato.stage)} → **Perda** — motivo: ${getDiscardReasonLabel(motivo)}.${recusado}`;
  }),
);

server.tool(
  'reopen_contact',
  'Reabre um contato em Perda (ou no antigo "Sem resposta"): volta para "A abordar" com a próxima atividade para hoje, como o Reabrir da tela. O orçamento recusado pela Perda continua Recusado: voltar a Proposta pede qualificar de novo e enviar uma nova versão. Ganho não se reabre por aqui — use undo_contact_win. Convertido não reabre.',
  { prospect_id: uuid('prospect_id') },
  executar(async ({ prospect_id }) => {
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    if (contato.stage === ETAPA_GANHO) return `${contato.contact_name} está em Ganho — para desfazer, use undo_contact_win.`;
    if (!REABRE.has(contato.stage)) {
      return `${contato.contact_name} não está em Perda (${getProspectStageLabel(contato.stage)}) — nada a reabrir.`;
    }
    await db.reabrir(prospect_id);
    return `✅ ${contato.contact_name} reaberto em "A abordar", com atividade para hoje.`;
  }),
);

// ── Tarefas ──────────────────────────────────────────────────────────────────
//
// Tarefa é o que ainda precisa ser feito ("mandar material até sexta"). NÃO é atividade:
// não conta toque, não agenda cadência e não move etapa. Excluir fica na tela.

async function tarefasDeUmContato({ prospect_id, incluir_concluidas }: TaskListArgs): Promise<string> {
  const [contato, tarefas, pessoas] = await Promise.all([
    db.buscarContato(prospect_id),
    db.tarefasDoContato(prospect_id, incluir_concluidas),
    db.nomesDasPessoas(),
  ]);
  if (tarefas.length === 0) return `${contato.contact_name} não tem tarefa${incluir_concluidas ? '' : ' pendente'}.`;
  return [
    `**Tarefas de ${contato.contact_name}${contato.company?.name ? ` (${contato.company.name})` : ''} — ${tarefas.length}:**`,
    '',
    ...tarefas.map((t) => fmt.tarefa(t, pessoas)),
  ].join('\n');
}

async function tarefasDeUmaPessoa({ responsavel, ate, limite }: TaskListArgs): Promise<string> {
  const [tarefas, pessoas] = await Promise.all([
    db.tarefasPendentesDe(await db.resolverPessoa(responsavel), ate, limite),
    db.nomesDasPessoas(),
  ]);
  const periodo = ate ? ` com prazo até ${fmt.data(ate)}` : '';
  if (tarefas.length === 0) return `Nenhuma tarefa pendente${periodo}.`;
  return [`**${tarefas.length} tarefa(s) pendente(s)${periodo}:**`, '', ...tarefas.map((t) => tarefaComContato(t, pessoas))].join('\n');
}

/** A tarefa com o contato e a empresa — lida fora da ficha do contato, ela precisa dizer de quem é. */
function tarefaComContato(t: db.TarefaComContato, pessoas: Map<string, string>): string {
  const contexto = t.prospect ? `${t.prospect.contact_name}${t.prospect.company?.name ? ` · ${t.prospect.company.name}` : ''}` : null;
  return `${fmt.tarefa(t, pessoas, contexto)}\n  Contato: \`${t.prospect_id}\``;
}

server.tool(
  'list_prospect_tasks',
  'Lista tarefas da Prospecção — o que ainda precisa ser feito com um contato. Tarefa NÃO é atividade: não conta toque nem move etapa. Com prospect_id, as tarefas daquele contato; sem, as pendentes de uma pessoa em todos os contatos (padrão: minhas), mais urgentes primeiro.',
  {
    prospect_id: uuid('prospect_id').optional(),
    responsavel: z.string().default('eu').describe('Sem prospect_id: "eu", nome ou UUID. Padrão: eu.'),
    ate: dataISO.optional().describe('Sem prospect_id: só pendentes com prazo até esta data (AAAA-MM-DD).'),
    incluir_concluidas: z.boolean().default(false).describe('Com prospect_id: inclui as já concluídas.'),
    limite: z.number().int().min(1).max(200).default(50),
  },
  executar(async (args) => (args.prospect_id ? tarefasDeUmContato(args) : tarefasDeUmaPessoa(args))),
);

server.tool(
  'create_prospect_task',
  'Cria uma tarefa para um contato da Prospecção ("ligar depois da feira", "mandar material até sexta"). Fica com o responsável do contato. NÃO registra toque — para registrar o que já aconteceu, use register_activity.',
  {
    prospect_id: uuid('prospect_id'),
    descricao: z.string().trim().min(1, 'Descreva a tarefa.').max(2000).describe('O que precisa ser feito.'),
    prazo: dataISO.describe('Data de conclusão (AAAA-MM-DD).'),
  },
  executar(async ({ prospect_id, descricao, prazo }) => {
    const contato = await db.buscarContato(prospect_id);
    exigirEditavel(contato);
    const [tarefa, pessoas] = await Promise.all([db.criarTarefa(prospect_id, descricao, prazo), db.nomesDasPessoas()]);
    return `✅ Tarefa criada para ${contato.contact_name}.\n\n${fmt.tarefa(tarefa, pessoas)}`;
  }),
);

server.tool(
  'update_prospect_task',
  'Altera uma tarefa da Prospecção: texto, prazo, ou marca como concluída (concluida=true) / pendente de novo (concluida=false). Envie só o que muda.',
  {
    task_id: uuid('task_id'),
    descricao: z.string().trim().min(1, 'Descreva a tarefa.').max(2000).optional(),
    prazo: dataISO.optional().describe('Nova data de conclusão (AAAA-MM-DD).'),
    concluida: z.boolean().optional(),
  },
  executar(async ({ task_id, ...mudancas }) => {
    if (Object.values(mudancas).every((v) => v === undefined)) {
      throw new db.ProspeccaoError('Nada para alterar: envie descricao, prazo ou concluida.');
    }
    const antes = await db.buscarTarefa(task_id);
    const contato = await db.buscarContato(antes.prospect_id);
    exigirEditavel(contato);
    const [tarefa, pessoas] = await Promise.all([db.atualizarTarefa(task_id, mudancas), db.nomesDasPessoas()]);
    return `✅ Tarefa de ${contato.contact_name} atualizada.\n\n${fmt.tarefa(tarefa, pessoas)}`;
  }),
);

// ── Métricas ─────────────────────────────────────────────────────────────────

interface PedidoDePeriodo {
  periodo: string;
  de?: string;
  ate?: string;
}

/** O agrupamento não muda o texto: o relatório não tem gráfico de evolução. */
function selecaoDoPeriodo({ periodo, de, ate }: PedidoDePeriodo): PeriodSelection {
  const preset = periodo as PeriodPreset;
  if (!isCustomPreset(preset)) return { preset, grain: 'semana' };
  if (!de || !ate) throw new db.ProspeccaoError('Período personalizado pede de e ate (AAAA-MM-DD).');
  const [from, to] = [de, ate].sort();
  return { preset, grain: 'semana', custom: { from, to } };
}

server.tool(
  'get_prospecting_metrics',
  'Métricas da Prospecção num período — o MESMO cálculo da aba Métricas: números do período com a variação contra o mesmo trecho do período anterior, a jornada (Qualificação: movidas e saíram para A abordar; Abordagem: ativados e até onde chegaram, com as taxas e o gargalo), leituras automáticas, o que precisa de ação (tarefa vencida, A abordar parado, BANT abaixo da meta), triagem da Base de empresas, saídas da Qualificação, saúde do BANT, tempo de ciclo, perdas e valor ganho. Com `corte`, quebra os ativados por alavanca, responsável ou tipo de conta, como a aba Canais.',
  {
    periodo: z.enum(PERIODOS).default('ultimos_30').describe(`Período: ${descrever(PERIOD_PRESET_OPTIONS)}. Para personalizado, envie de e ate.`),
    de: dataISO.optional().describe('Só para personalizado: início (AAAA-MM-DD).'),
    ate: dataISO.optional().describe('Só para personalizado: fim (AAAA-MM-DD).'),
    responsavel: z.string().optional().describe('Filtra por responsável: "eu", nome ou UUID.'),
    alavanca: z.enum(ALAVANCAS).optional().describe('Filtra por alavanca.'),
    tipo_conta: z.enum([...TIPOS, 'sem_tipo'] as [string, ...string[]]).optional().describe('Filtra por tipo de conta: ancora, ponte, satelite ou sem_tipo.'),
    corte: z.enum(['lever', 'owner', 'tipo_conta']).optional().describe('Quebra os ativados por alavanca (lever), responsável (owner) ou tipo de conta (tipo_conta).'),
  },
  executar(async ({ periodo, de, ate, responsavel, alavanca, tipo_conta, corte }) => {
    const selecao = selecaoDoPeriodo({ periodo, de, ate });
    const [dados, pessoas, ownerId] = await Promise.all([
      db.dadosDasMetricas(inicioDaLeitura(selecao)),
      db.nomesDasPessoas(),
      resolverOpcional(responsavel),
    ]);
    return relatorioDeMetricas(dados, {
      selecao,
      filtro: { ownerId, lever: alavanca, tipoConta: tipo_conta as FiltroDeTipoDeConta | undefined },
      corte: corte as CorteDeCanal | undefined,
      pessoas,
    });
  }),
);

// ── Boot ─────────────────────────────────────────────────────────────────────

async function main() {
  await server.connect(new StdioServerTransport());
  console.error('[og-pulse-prospeccao] MCP server running on stdio');
}

main().catch((e) => {
  console.error('[og-pulse-prospeccao] Fatal error:', e);
  process.exit(1);
});
