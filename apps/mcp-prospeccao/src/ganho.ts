/**
 * Ganho pelo chat (US-0093, decisão 7): o Ganho novo cria o projeto em Planejamento, com as mesmas
 * perguntas da tela — o GP, a confirmação das parcelas (datas de emissão da NF e de vencimento) e o
 * CNPJ de faturamento (ou pendente) — e a mesma função do banco (`registrar_ganho_com_projeto`).
 * Faltando alguma resposta, nada é gravado: a ferramenta devolve o que perguntar à pessoa.
 * Corrigir um Ganho já registrado continua com `mark_prospect_won`.
 */

import { ESTADO_DO_ORCAMENTO } from '@/lib/budget/estadoDoOrcamento.constants';
import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { formatCNPJ, validateCNPJ } from '@/lib/masks';
import { canWin, getProspectStageLabel, toISODate, type ProspectStage, type ProspectWithCompany } from '@/types/prospect';
import * as db from './data.js';
import { data as dataBr, reais } from './format.js';
import { ganhoPeloOrcamento } from './proposta.js';
import type {
  DecisoesDoProjeto,
  GanhoComProjeto,
  OrcamentoDoContato,
  ParcelaConfirmada,
  ParcelaDoGanho,
  PedidoDoGanho,
  PerguntaDoProjeto,
  ProjetoDoGanho,
} from './types.js';

const ETAPA_GANHO: ProspectStage = 'ganho';
const hoje = () => toISODate(new Date());
const soDigitos = (cnpj: string) => cnpj.replace(/\D/g, '');

// ── Mark_contact_won ─────────────────────────────────────────────────────────

/** Ganho novo (com o projeto) ou correção do Ganho já registrado (data e valor). */
export async function registrarGanho(p: ProspectWithCompany, pedido: PedidoDoGanho): Promise<string> {
  if (p.stage === ETAPA_GANHO) return corrigirGanho(p, pedido);
  exigirOrigemDoGanho(p);
  return ganharComProjeto(p, pedido);
}

/** Corrigir só o valor não pode apagar a data, nem corrigir a data apagar o valor. */
async function corrigirGanho(p: ProspectWithCompany, pedido: PedidoDoGanho): Promise<string> {
  const dia = pedido.data ?? p.won_on ?? hoje();
  const valor = pedido.valor ?? p.won_value ?? null;
  await db.marcarGanho(p.id, dia, valor, null, pedido.servicoId);
  return resumoDoGanho(p, dia, valor, true);
}

function exigirOrigemDoGanho(p: ProspectWithCompany): void {
  if (canWin(p)) return;
  throw new db.ProspeccaoError(
    `${p.contact_name} está em "${getProspectStageLabel(p.stage)}". Ganho só de Proposta, com o orçamento enviado ao cliente — envie o orçamento (ou mova para Proposta com move_contact_stage, confirmando o envio).`,
  );
}

async function ganharComProjeto(p: ProspectWithCompany, pedido: PedidoDoGanho): Promise<string> {
  const { orcamento, outrosEnviados } = await ganhoPeloOrcamento(p.id, pedido.orcamentoId ?? null);
  const pergunta = { oQue: `registrar o Ganho de ${p.contact_name} e criar o projeto`, ferramenta: 'mark_contact_won' };
  const pendencias = await pendenciasDoProjeto(p, orcamento?.id ?? null, pedido, pergunta);
  if (pendencias) return pendencias;
  const ganho = ganhoDoPedido(p.id, pedido, orcamento);
  const projetoId = await db.registrarGanhoComProjeto(ganho);
  const depois = await db.buscarContato(p.id);
  const resumo = resumoDoGanho(p, ganho.dia, depois.won_value ?? null, false) + recusadosNoGanho(outrosEnviados);
  return `${resumo}\n${await resumoDoProjeto(projetoId, orcamento, ganho)}`;
}

function ganhoDoPedido(prospectId: string, pedido: PedidoDoGanho, orcamento: OrcamentoDoContato | null): GanhoComProjeto {
  return {
    ...projetoDoPedido(prospectId, pedido),
    dia: pedido.data ?? hoje(),
    orcamentoId: orcamento?.id ?? pedido.orcamentoId ?? null,
    servicoId: pedido.servicoId ?? null,
  };
}

const recusadosNoGanho = (n: number) =>
  n > 0 ? ` ${n === 1 ? 'O outro orçamento enviado virou' : `Os outros ${n} orçamentos enviados viraram`} Recusado (outra versão aceita).` : '';

function resumoDoGanho(p: ProspectWithCompany, dia: string, valor: number | null, corrigindo: boolean): string {
  const acao = corrigindo ? `Ganho de ${p.contact_name} corrigido` : `${p.contact_name}: ${getProspectStageLabel(p.stage)} → **Ganho**`;
  const quanto =
    valor === null
      ? 'sem valor — o card fica sinalizado até alguém preencher (chame mark_contact_won de novo com o valor)'
      : `valor ${reais(Number(valor))}`;
  return `✅ ${acao} — em ${dataBr(dia)}, ${quanto}.`;
}

// ── Create_project_from_win ──────────────────────────────────────────────────

const ehAceito = (o: OrcamentoDoContato) => estadoDoOrcamento(o.status) === ESTADO_DO_ORCAMENTO.ACEITO;

/** O Ganho com orçamento aceito que ficou sem projeto (registrado antes da US-0093). */
export async function criarProjetoDoGanho(p: ProspectWithCompany, decisoes: DecisoesDoProjeto): Promise<string> {
  if (p.stage !== ETAPA_GANHO) {
    throw new db.ProspeccaoError(`${p.contact_name} não está em Ganho. Registre o Ganho com mark_contact_won: ele já cria o projeto.`);
  }
  const aceito = (await db.orcamentosDoContato(p.id)).find(ehAceito) ?? null;
  const pergunta = { oQue: `criar o projeto do Ganho de ${p.contact_name}`, ferramenta: 'create_project_from_win' };
  const pendencias = await pendenciasDoProjeto(p, aceito?.id ?? null, decisoes, pergunta);
  if (pendencias) return pendencias;
  const projeto = projetoDoPedido(p.id, decisoes);
  return `✅ ${await resumoDoProjeto(await db.criarProjetoDoGanho(projeto), aceito, projeto)}`;
}

// ── O que o projeto pede ─────────────────────────────────────────────────────

/** Com todas as respostas, o que vai ao banco: CNPJ só com dígitos, e confirmado só se informado. */
function projetoDoPedido(prospectId: string, d: DecisoesDoProjeto): ProjetoDoGanho {
  const cnpj = d.cnpjDeFaturamento ? soDigitos(d.cnpjDeFaturamento) : null;
  return { prospectId, gpId: d.gpId ?? '', parcelas: d.parcelas ?? [], cnpj, cnpjConfirmado: cnpj !== null };
}

function exigirCnpjDeFaturamento(d: DecisoesDoProjeto): void {
  if (!d.cnpjDeFaturamento) return;
  if (d.cnpjPendente) throw new db.ProspeccaoError('Envie o CNPJ de faturamento ou cnpj_pendente=true, não os dois.');
  if (!validateCNPJ(d.cnpjDeFaturamento)) throw new db.ProspeccaoError('CNPJ de faturamento inválido: confira os dígitos.');
}

/**
 * O que falta perguntar à pessoa antes de gravar, ou `null` com tudo respondido. Sem o orçamento
 * visível (sem `orcamento:ler`), as parcelas não se conferem aqui: quem decide é o banco.
 */
export async function pendenciasDoProjeto(
  p: ProspectWithCompany,
  orcamentoId: string | null,
  d: DecisoesDoProjeto,
  pedido: PerguntaDoProjeto,
): Promise<string | null> {
  exigirCnpjDeFaturamento(d);
  const sugeridas = orcamentoId ? await db.parcelasDoGanho(orcamentoId) : null;
  const blocos = [await blocoDoGp(d.gpId), blocoDasParcelas(sugeridas, d.parcelas), blocoDoCnpj(p, d)].filter(Boolean);
  if (blocos.length === 0) return null;
  return [
    `Nada foi gravado. Para ${pedido.oQue} em Planejamento, pergunte à pessoa:`,
    ...blocos,
    `Com as respostas, chame ${pedido.ferramenta} de novo com os mesmos dados e o que faltava.`,
  ].join('\n\n');
}

async function blocoDoGp(gpId?: string): Promise<string | null> {
  if (gpId) return null;
  const gestores = await db.gestoresDeProjeto();
  if (gestores.length === 0) {
    return '**GP do projeto:** ninguém no Pulse gere projetos ainda (perfil com projeto:editar). Peça a quem administra o Pulse para dar o perfil a alguém.';
  }
  return ['**GP do projeto** (envie gp_id):', ...gestores.map((g) => `- ${g.nome} — \`${g.id}\``)].join('\n');
}

const linhaDaParcela = (p: ParcelaDoGanho) =>
  `- ${p.numero}ª · ${reais(p.valor)} · emissão da NF ${dataBr(p.emissao)} · vencimento ${dataBr(p.vencimento)}`;

function blocoDasParcelas(sugeridas: ParcelaDoGanho[] | null, dadas?: ParcelaConfirmada[]): string | null {
  const enviadas = dadas?.length ?? 0;
  if (!sugeridas || enviadas === sugeridas.length) return null;
  if (sugeridas.length === 0) return '**Parcelas:** o orçamento não tem parcela fixa (por hora ou sem parcela fixa). Chame de novo sem `parcelas`.';
  const sugestao = JSON.stringify(sugeridas.map(({ vencimento, emissao }) => ({ vencimento, emissao })));
  return [
    `**Parcelas do orçamento** (${sugeridas.length}) — confirme as datas de emissão da NF e de vencimento; o valor vem do orçamento e não muda:`,
    ...sugeridas.map(linhaDaParcela),
    enviadas > 0 ? `Vieram ${enviadas} parcela(s); o orçamento tem ${sugeridas.length}.` : '',
    `Envie \`parcelas\` na ordem, uma por parcela, com a emissão até o vencimento. As datas sugeridas: ${sugestao}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function blocoDoCnpj(p: ProspectWithCompany, d: DecisoesDoProjeto): string | null {
  if (d.cnpjDeFaturamento || d.cnpjPendente) return null;
  const sugerido = p.company?.cnpj ? `o da empresa, ${formatCNPJ(p.company.cnpj)}` : 'nenhum: a empresa está sem CNPJ cadastrado';
  return [
    `**CNPJ de faturamento** — sugerido: ${sugerido}.`,
    '- Confirmado ou informado outro: envie cnpj_de_faturamento.',
    '- Sem a resposta agora: cnpj_pendente=true. O projeto fica com o CNPJ da matriz do cliente, sem confirmação, com o aviso no sino até alguém informar; a primeira NF não sai sem ele.',
  ].join('\n');
}

async function resumoDoProjeto(projetoId: string, orcamento: OrcamentoDoContato | null, projeto: ProjetoDoGanho): Promise<string> {
  const nome = orcamento ? `"${orcamento.title}" ` : '';
  const gp = (await db.nomesDasPessoas()).get(projeto.gpId) ?? 'o escolhido';
  const parcelas = projeto.parcelas.length > 0 ? ` ${projeto.parcelas.length} parcela(s) com as datas confirmadas.` : '';
  const cnpj = projeto.cnpj
    ? ` CNPJ de faturamento ${formatCNPJ(projeto.cnpj)} confirmado.`
    : ' CNPJ de faturamento pendente: fica o da matriz do cliente, sem confirmação, até alguém informar (a primeira NF não sai sem ele).';
  return `Projeto ${nome}criado em Planejamento (\`${projetoId}\`), com GP ${gp}.${parcelas}${cnpj}`;
}
