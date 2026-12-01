import { rotuloDoRegime } from '@/lib/configuracoes/regimeTributario';
import type { CapabilityRequirement } from '@/lib/access/capabilities';
import {
  EtapaDoItem,
  type ColunaDoKanban,
  type ContagensDeConfiguracao,
  type EstadoDaConfiguracao,
  type ItemConfiguracao,
  type ItemConfiguracaoId,
} from '@/types/configuracao';

/**
 * O "mínimo para a conta funcionar" (US-0065, ADR-0058).
 *
 * Regras que este arquivo carrega:
 *
 * 1. **A lista é fechada.** Cada item é obrigatório ou opcional por decisão de produto
 *    (Victor, 30/11/2026), não por heurística. Mudar a lista é mudar a história.
 *
 * 2. **Nenhum progresso é gravado.** Cada item é avaliado sobre contagens do dado atual, como o
 *    guia do dono (ADR-0032). Quem apaga o dado vê o item voltar para "Falta".
 *
 * 3. **Só "existe ou não existe".** As contagens não trazem valor: preço, percentual e custo
 *    ficam no banco. O resumo de cada item é feito de números de linhas, nunca de dinheiro.
 *
 * Minha conta (o admin no time) e Empresa entram na lista com a US-0066, quando passam a ter
 * tela e regra própria.
 */

/** Na ordem em que aparecem na Visão geral, que é a ordem do menu. */
export const ITENS_DE_CONFIGURACAO: readonly ItemConfiguracao[] = [
  { id: 'cadastro', titulo: 'Seu cadastro no time', url: '/configuracoes/minha-conta', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'empresa', titulo: 'Empresa', url: '/configuracoes/empresa', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'perfis', titulo: 'Perfis de acesso', url: '/configuracoes/perfis', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'excecoes', titulo: 'Exceções', url: '/configuracoes/excecoes', obrigatorio: false, capacidade: 'configuracao:editar' },
  { id: 'servicos', titulo: 'Serviços', url: '/configuracoes/servicos', obrigatorio: true, capacidade: 'catalogo:editar' },
  { id: 'precos', titulo: 'Tabela de preços', url: '/configuracoes/precos', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'financeiro', titulo: 'Financeiro', url: '/configuracoes/financeiro', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'impostos', titulo: 'Impostos', url: '/configuracoes/impostos', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'encargos', titulo: 'Encargos da folha', url: '/configuracoes/encargos', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'centros', titulo: 'Centros de custo', url: '/configuracoes/centros-de-custo', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'feriados', titulo: 'Feriados e folgas', url: '/configuracoes/feriados', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'atividades', titulo: 'Atividades internas', url: '/configuracoes/atividades', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'lembretes', titulo: 'Lembretes de timesheet', url: '/configuracoes/lembretes', obrigatorio: true, capacidade: 'configuracao:editar' },
  { id: 'integracoes', titulo: 'Integrações', url: '/configuracoes/integracoes', obrigatorio: false, capacidade: 'integracoes:gerir' },
];

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** `comecado`: há dado, mas não o bastante para o pronto (vai para "Em andamento"). */
type Avaliacao = (c: ContagensDeConfiguracao, ano: number) => { pronto: boolean; resumo: string; comecado?: boolean };

/** Itens que a conta já recebe prontos ao nascer: no kanban, levam a marca "Padrão". */
const PADRAO_DA_CONTA: ReadonlySet<ItemConfiguracaoId> = new Set(['perfis', 'centros', 'feriados', 'atividades', 'lembretes']);

function resumoServicos(c: ContagensDeConfiguracao): string {
  if (c.servicosCompletos) return plural(c.servicosCompletos, 'serviço ativo', 'serviços ativos');
  if (c.servicosCadastrados) return plural(c.servicosCadastrados, 'serviço sem centro de custo ou inativo', 'serviços sem centro de custo ou inativos');
  return 'Nenhum serviço';
}

function resumoPrecos(c: ContagensDeConfiguracao): string {
  if (c.precosComValor) return plural(c.precosComValor, 'valor por hora', 'valores por hora');
  if (c.precosCadastrados) return plural(c.precosCadastrados, 'papel sem valor/hora', 'papéis sem valor/hora');
  return 'Nenhum papel com valor/hora';
}

function resumoEmpresa(c: ContagensDeConfiguracao): string {
  if (!c.empresaFaltando) return 'Dados e endereço completos';
  if (c.empresaFaltando === c.empresaObrigatorios) return 'CNPJ e endereço';
  return plural(c.empresaFaltando, 'campo a preencher', 'campos a preencher');
}

function resumoCadastro(c: ContagensDeConfiguracao): string {
  if (c.cadastroCompleto) return 'Cargo, vínculo e valor mensal';
  return c.cadastroComecado ? 'Falta cargo ou valor mensal' : 'Vínculo e valor mensal';
}

const AVALIACOES: Record<ItemConfiguracaoId, Avaliacao> = {
  cadastro: (c) => ({ pronto: c.cadastroCompleto, comecado: c.cadastroComecado, resumo: resumoCadastro(c) }),
  empresa: (c) => ({
    pronto: c.empresaFaltando === 0,
    comecado: c.empresaFaltando < c.empresaObrigatorios,
    resumo: resumoEmpresa(c),
  }),
  perfis: (c) => ({ pronto: c.perfis > 0, resumo: plural(c.perfis, 'perfil', 'perfis') }),
  excecoes: (c) => ({ pronto: c.excecoes > 0, resumo: c.excecoes ? plural(c.excecoes, 'exceção', 'exceções') : 'Nenhuma' }),
  servicos: (c) => ({ pronto: c.servicosCompletos > 0, comecado: c.servicosCadastrados > 0, resumo: resumoServicos(c) }),
  precos: (c) => ({ pronto: c.precosComValor > 0, comecado: c.precosCadastrados > 0, resumo: resumoPrecos(c) }),
  financeiro: (c) => ({
    pronto: c.financeiroVigente > 0,
    resumo: c.financeiroVigente ? 'Percentuais vigentes' : 'Percentuais de orçamento não salvos',
  }),
  impostos: (c) => ({ pronto: c.impostosInformados, resumo: c.impostosInformados ? 'Alíquota informada' : 'Informe a alíquota do mês' }),
  encargos: (c) => ({ pronto: !!c.regimeTributario, resumo: rotuloDoRegime(c.regimeTributario) ?? 'Escolha o regime tributário' }),
  centros: (c) => ({
    pronto: c.centrosAtivos > 0,
    resumo: c.centrosAtivos ? plural(c.centrosAtivos, 'centro ativo', 'centros ativos') : 'Nenhum centro ativo',
  }),
  feriados: (c, ano) => ({
    pronto: c.feriadosDoAno > 0,
    resumo: c.feriadosDoAno ? `${plural(c.feriadosDoAno, 'feriado', 'feriados')} em ${ano}` : `Nenhum feriado em ${ano}`,
  }),
  atividades: (c) => ({
    pronto: c.atividadesAtivas > 0,
    resumo: c.atividadesAtivas ? plural(c.atividadesAtivas, 'atividade', 'atividades') : 'Nenhuma atividade ativa',
  }),
  // Os lembretes têm padrão de código mesmo sem linha salva: a conta já nasce com eles.
  lembretes: () => ({ pronto: true, resumo: 'Lembrete semanal e alerta' }),
  integracoes: (c) => ({ pronto: c.contaAzulConectada, resumo: c.contaAzulConectada ? 'Conta Azul conectada' : 'Nenhuma conectada' }),
};

/**
 * Avalia os itens que a pessoa pode ver. Quem não tem a capacidade de um item não o vê nem o
 * conta: o contador do avatar fala só do que ela consegue resolver.
 */
export function avaliarConfiguracao(
  contagens: ContagensDeConfiguracao,
  podeVer: (capacidade: CapabilityRequirement) => boolean,
  ano: number,
): EstadoDaConfiguracao {
  const itens = ITENS_DE_CONFIGURACAO.filter((item) => podeVer(item.capacidade)).map((item) => {
    const { pronto, resumo, comecado } = AVALIACOES[item.id](contagens, ano);
    return { item, pronto, resumo, etapa: etapaDe(pronto, !!comecado), padrao: pronto && PADRAO_DA_CONTA.has(item.id) };
  });
  const obrigatorios = itens.filter((e) => e.item.obrigatorio);
  const pendentes = obrigatorios.filter((e) => !e.pronto);
  return {
    itens,
    obrigatorios: obrigatorios.length,
    prontos: obrigatorios.length - pendentes.length,
    pendentes,
    opcionais: itens.filter((e) => !e.item.obrigatorio),
    contaPronta: pendentes.length === 0,
  };
}

function etapaDe(pronto: boolean, comecado: boolean): EtapaDoItem {
  if (pronto) return EtapaDoItem.PRONTO;
  return comecado ? EtapaDoItem.EM_ANDAMENTO : EtapaDoItem.A_CONFIGURAR;
}

const COLUNAS: ReadonlyArray<[EtapaDoItem, string]> = [
  [EtapaDoItem.A_CONFIGURAR, 'A configurar'],
  [EtapaDoItem.EM_ANDAMENTO, 'Em andamento'],
  [EtapaDoItem.PRONTO, 'Pronto'],
];

/** As três colunas do kanban da Visão geral, só com os obrigatórios, na ordem do menu. */
export function montarKanban(estado: EstadoDaConfiguracao): ColunaDoKanban[] {
  const obrigatorios = estado.itens.filter((e) => e.item.obrigatorio);
  return COLUNAS.map(([etapa, titulo]) => ({ etapa, titulo, itens: obrigatorios.filter((e) => e.etapa === etapa) }));
}

/** Url → pendente, para o menu marcar o item. */
export function urlsPendentes(estado: EstadoDaConfiguracao | undefined): Set<string> {
  return new Set((estado?.pendentes ?? []).map((e) => e.item.url));
}
