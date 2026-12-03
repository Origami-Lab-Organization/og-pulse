/**
 * Regras da visão do membro (US-0086). Sem React e sem Supabase: o que a tela decide a partir dos
 * dados, para ser testado isolado.
 */
import {
  AbaDoMembro,
  EstadoDaTelaDoMembro,
  StatusDoMarco,
  type DadosDoMembro,
  type MarcoDoProjeto,
  type MinhasHoras,
  type MinhasHorasDB,
  type PessoaDaEquipe,
  type PessoaDaEquipeDB,
  type TrilhaDoProjeto,
} from '@/types/visaoDoMembro';

export const TRILHA_PORTFOLIO: TrilhaDoProjeto = { label: 'Portfólio', href: '/projetos/portfolio' };
export const TRILHA_PRODUTOS: TrilhaDoProjeto = { label: 'Produtos', href: '/projetos/produtos' };
export const TRILHA_MEUS_PROJETOS: TrilhaDoProjeto = { label: 'Meus Projetos', href: '/my-projects' };

/**
 * O caminho no topo leva a uma tela que a pessoa abre: Produtos (produto interno, com
 * `produto:ler`), Portfólio (com `portfolio:ler`) ou, sem nenhum dos dois, Meus Projetos.
 */
export function trilhaDoProjeto(opcoes: {
  produtoInterno: boolean;
  podeVerPortfolio: boolean;
  podeVerProdutos: boolean;
}): TrilhaDoProjeto {
  if (opcoes.produtoInterno && opcoes.podeVerProdutos) return TRILHA_PRODUTOS;
  if (opcoes.podeVerPortfolio) return TRILHA_PORTFOLIO;
  return TRILHA_MEUS_PROJETOS;
}

/** Marcos em aberto de hoje em diante, do mais próximo para o mais distante. */
export function proximosMarcos(marcos: MarcoDoProjeto[], hoje: Date, limite = 3): MarcoDoProjeto[] {
  const dia = hoje.toISOString().slice(0, 10);
  return marcos
    .filter((m) => m.status !== StatusDoMarco.CONCLUIDO && !m.concluidoEm && m.data >= dia)
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, limite);
}

/** As abas do membro: as 7 de sempre, E-mails e Reuniões conforme a capacidade. */
export function abasDoMembro(opcoes: { podeVerEmails: boolean; podeVerReunioes: boolean }): AbaDoMembro[] {
  const abas = [
    AbaDoMembro.VISAO_GERAL,
    AbaDoMembro.OBJETIVOS,
    AbaDoMembro.ROADMAP,
    AbaDoMembro.EQUIPE,
    AbaDoMembro.STAKEHOLDERS,
    AbaDoMembro.ATIVIDADES,
    AbaDoMembro.ARQUIVOS,
  ];
  if (opcoes.podeVerEmails) abas.push(AbaDoMembro.EMAILS);
  if (opcoes.podeVerReunioes) abas.push(AbaDoMembro.REUNIOES);
  return abas;
}

/** `?tab=` abre a aba pedida quando ela existe; sem isso, a Visão Geral. */
export function abaInicialDoMembro(pedida: string | null, abas: AbaDoMembro[]): AbaDoMembro {
  const achada = abas.find((aba) => aba === pedida);
  return achada ?? AbaDoMembro.VISAO_GERAL;
}

export const MINHAS_HORAS_VAZIAS: MinhasHoras = { planejadoTotal: 0, lancadoTotal: 0, planejadoNoMes: 0, lancadoNoMes: 0 };

export function paraMinhasHoras(linha: MinhasHorasDB | undefined): MinhasHoras {
  if (!linha) return MINHAS_HORAS_VAZIAS;
  return {
    planejadoTotal: Number(linha.planejado_total) || 0,
    lancadoTotal: Number(linha.lancado_total) || 0,
    planejadoNoMes: Number(linha.planejado_no_mes) || 0,
    lancadoNoMes: Number(linha.lancado_no_mes) || 0,
  };
}

/** As horas da pessoa por projeto, a partir das linhas de `minhas_horas_nos_projetos`. */
export function minhasHorasPorProjeto(linhas: MinhasHorasDB[]): Map<string, MinhasHoras> {
  return new Map(linhas.map((linha) => [linha.project_id, paraMinhasHoras(linha)]));
}

export function paraPessoaDaEquipe(linha: PessoaDaEquipeDB): PessoaDaEquipe {
  return {
    employeeId: linha.employee_id,
    nome: linha.nome,
    cargo: linha.cargo ?? null,
    fotoUrl: linha.foto_url ?? null,
    papel: linha.papel ?? null,
    gerente: Boolean(linha.gerente),
  };
}

/** O papel que aparece ao lado do nome: GP para o gerente, o papel no projeto, ou o cargo. */
export function papelNaEquipe(pessoa: PessoaDaEquipe): string {
  if (pessoa.gerente) return 'GP';
  return pessoa.papel?.trim() || pessoa.cargo?.trim() || '—';
}

/** A pessoa está na equipe do projeto (alocada, no legado ou é o GP). */
export function estaNaEquipe(equipe: PessoaDaEquipe[], employeeId: string | undefined): boolean {
  if (!employeeId) return false;
  return equipe.some((pessoa) => pessoa.employeeId === employeeId);
}

/** Carregando, falhou, sem acesso (não está na equipe ou o projeto não veio) ou pronta. */
export function estadoDaTelaDoMembro(leituras: {
  carregando: boolean;
  falhou: boolean;
  temProjeto: boolean;
  dados: DadosDoMembro | undefined;
  employeeId: string | undefined;
}): EstadoDaTelaDoMembro {
  if (leituras.carregando) return EstadoDaTelaDoMembro.CARREGANDO;
  if (leituras.falhou) return EstadoDaTelaDoMembro.FALHOU;
  const naEquipe = leituras.dados ? estaNaEquipe(leituras.dados.equipe, leituras.employeeId) : false;
  return leituras.temProjeto && naEquipe ? EstadoDaTelaDoMembro.PRONTA : EstadoDaTelaDoMembro.SEM_ACESSO;
}
