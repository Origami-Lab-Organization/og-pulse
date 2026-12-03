import {
  AbaDosPerfis,
  type AlteracoesDePerfil,
  type AtribuicaoDePerfil,
  type ContextoDaTrava,
  type OverrideWithPerson,
  type PersonWithRole,
  type ResultadoDasAtribuicoes,
  type SeloDeExcecao,
  SituacaoDasPessoas,
  type TravaDaPessoa,
} from '@/types/accessProfile';

/**
 * Regras da aba Pessoas de Perfis de acesso (US-0075). Sem I/O: a tela guarda as trocas e o
 * banco continua sendo a barreira (policy de `pessoa:editar-papel`, ninguém troca o próprio,
 * super-admin travado e a invariante do último administrador).
 */

/** Valor do filtro que mostra todo mundo. Não é id de perfil, então não colide com nenhum. */
export const TODOS_OS_PERFIS = 'todos';

// ---------- URL ----------

/** A aba vem de `?aba=`. Sem o parâmetro, ou com valor estranho, abre em Pessoas. */
export function lerAba(params: URLSearchParams): AbaDosPerfis {
  return params.get('aba') === AbaDosPerfis.CAPACIDADES ? AbaDosPerfis.CAPACIDADES : AbaDosPerfis.PESSOAS;
}

/** O filtro por perfil vem de `?perfil=`; só vale na aba Pessoas. */
export function lerFiltroDePerfil(params: URLSearchParams): string | null {
  return params.get('perfil') || null;
}

/**
 * Parâmetros de uma visão. Pessoas é a padrão e não aparece na URL; o filtro só acompanha Pessoas,
 * para o link de Capacidades não arrastar um filtro que lá não existe.
 */
export function parametrosDosPerfis(aba: AbaDosPerfis, perfil: string | null): URLSearchParams {
  const params = new URLSearchParams();
  if (aba === AbaDosPerfis.CAPACIDADES) params.set('aba', aba);
  else if (perfil) params.set('perfil', perfil);
  return params;
}

/** O endereço relativo do "N pessoas" de um perfil: a aba Pessoas já filtrada. */
export function linkDasPessoasDoPerfil(roleId: string): string {
  return `?${parametrosDosPerfis(AbaDosPerfis.PESSOAS, roleId).toString()}`;
}

// ---------- filtro e busca ----------

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

/** Quem entra em cada situação. Convite pendente é gente chegando, então conta como ativa. */
const STATUS_DA_SITUACAO: Record<Exclude<SituacaoDasPessoas, SituacaoDasPessoas.TODAS>, ReadonlySet<string>> = {
  [SituacaoDasPessoas.ATIVAS]: new Set(['ativo', 'aguardando_confirmacao']),
  [SituacaoDasPessoas.EM_DESLIGAMENTO]: new Set(['em_desligamento']),
  [SituacaoDasPessoas.DESLIGADAS]: new Set(['desligado']),
};

export function naSituacao(pessoa: PersonWithRole, situacao: SituacaoDasPessoas): boolean {
  return situacao === SituacaoDasPessoas.TODAS || STATUS_DA_SITUACAO[situacao].has(pessoa.status);
}

/**
 * Busca por nome (sem acento nem caixa), situação e filtro pelo perfil GRAVADO. Filtrar pelo
 * gravado, e não pelo escolhido na tela, evita que a linha suma da lista no meio da troca.
 */
export function filtrarPessoas(
  pessoas: readonly PersonWithRole[],
  busca: string,
  perfilId: string | null,
  situacao: SituacaoDasPessoas = SituacaoDasPessoas.TODAS,
): PersonWithRole[] {
  const termo = normalizar(busca);
  return pessoas.filter(
    (p) =>
      naSituacao(p, situacao) && (!perfilId || p.roleId === perfilId) && (!termo || normalizar(p.nome).includes(termo)),
  );
}

// ---------- trava ----------

export function travaDaPessoa(pessoa: PersonWithRole, contexto: ContextoDaTrava): TravaDaPessoa {
  const ehVoce = !!contexto.usuarioAtual && pessoa.userId === contexto.usuarioAtual;
  const ehSuperAdmin = !!contexto.superAdminId && pessoa.userId === contexto.superAdminId;
  return { ehVoce, ehSuperAdmin, travada: ehVoce || ehSuperAdmin };
}

// ---------- trocas ----------

/** O perfil que a linha mostra: a troca pendente, se houver; senão, o gravado. */
export function perfilNaTela(pessoa: PersonWithRole, alteracoes: AlteracoesDePerfil): string | null {
  return alteracoes[pessoa.userId] ?? pessoa.roleId;
}

/** Escolher um perfil. Voltar ao gravado tira a troca, para o Salvar desativar sozinho. */
export function escolherPerfil(alteracoes: AlteracoesDePerfil, pessoa: PersonWithRole, roleId: string): AlteracoesDePerfil {
  const resto = { ...alteracoes };
  if (roleId === pessoa.roleId) delete resto[pessoa.userId];
  else resto[pessoa.userId] = roleId;
  return resto;
}

export function linhaAlterada(pessoa: PersonWithRole, alteracoes: AlteracoesDePerfil): boolean {
  const escolhido = alteracoes[pessoa.userId];
  return escolhido !== undefined && escolhido !== pessoa.roleId;
}

/**
 * O que gravar: só trocas de verdade, de pessoas que existem e não estão travadas. A linha travada
 * nem deixa escolher; o filtro aqui é a segunda barreira da tela, não a do banco.
 */
export function atribuicoesASalvar(
  alteracoes: AlteracoesDePerfil,
  pessoas: readonly PersonWithRole[],
  contexto: ContextoDaTrava,
): AtribuicaoDePerfil[] {
  return pessoas
    .filter((p) => linhaAlterada(p, alteracoes) && !travaDaPessoa(p, contexto).travada)
    .map((p) => ({ userId: p.userId, roleId: alteracoes[p.userId], nome: p.nome }));
}

/** Depois de salvar, só as trocas recusadas continuam na tela. */
export function manterSoAsRecusadas(alteracoes: AlteracoesDePerfil, recusadas: readonly string[]): AlteracoesDePerfil {
  const ficam = new Set(recusadas);
  return Object.fromEntries(Object.entries(alteracoes).filter(([userId]) => ficam.has(userId)));
}

/** Junta cada troca com o que o banco respondeu, na mesma ordem em que foram enviadas. */
export function separarResultados(
  atribuicoes: readonly AtribuicaoDePerfil[],
  resultados: readonly PromiseSettledResult<unknown>[],
  explicar: (erro: unknown) => string,
): ResultadoDasAtribuicoes {
  const saida: ResultadoDasAtribuicoes = { gravadas: [], falhas: [] };
  atribuicoes.forEach((a, i) => {
    const r = resultados[i];
    if (r.status === 'fulfilled') saida.gravadas.push(a.userId); // harness-ok: estado do Promise.allSettled, não do domínio
    else saida.falhas.push({ userId: a.userId, nome: a.nome, mensagem: explicar(r.reason) });
  });
  return saida;
}

// ---------- exceções ----------

/** `valid_until` é data sem hora: formata sem passar por fuso, para não virar o dia anterior. */
export function formatarPrazoCurto(data: string): string {
  const [, mes, dia] = data.split('-');
  return `${dia}/${mes}`;
}

export function textoDoSelo(selo: SeloDeExcecao): string {
  const nome = selo.concede ? selo.rotulo : `Sem ${selo.rotulo.charAt(0).toLowerCase()}${selo.rotulo.slice(1)}`;
  return selo.prazo ? `${nome} · até ${formatarPrazoCurto(selo.prazo)}` : nome;
}

/**
 * A exceção vale hoje: sem prazo, ou com prazo de hoje em diante. Espelha o
 * `valid_until IS NULL OR valid_until >= hoje` de `has_capability`.
 */
export function excecaoVigente(validaAte: string | null | undefined, hoje: string): boolean {
  return !validaAte || validaAte >= hoje;
}

/**
 * Exceções que valem hoje, por pessoa. A vencida sai: `has_capability` já a ignora, e mostrar
 * seria dizer que a pessoa tem o que não tem.
 */
export function excecoesPorPessoa(
  excecoes: readonly OverrideWithPerson[],
  rotulos: ReadonlyMap<string, string>,
  hoje: string,
): Map<string, SeloDeExcecao[]> {
  const porPessoa = new Map<string, SeloDeExcecao[]>();
  for (const o of excecoes) {
    if (!excecaoVigente(o.valid_until, hoje)) continue;
    const selo = { capability: o.capability, rotulo: rotulos.get(o.capability) ?? o.capability, prazo: o.valid_until, concede: o.enabled };
    porPessoa.set(o.user_id, [...(porPessoa.get(o.user_id) ?? []), selo]);
  }
  return porPessoa;
}
