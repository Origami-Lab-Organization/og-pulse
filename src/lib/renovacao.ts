import { JANELA_DA_RENOVACAO_DIAS } from '@/lib/encerramento.constants';
import { segueALinhaProjetos } from '@/lib/encerramento';
import type { PortfolioDaLinha } from '@/lib/catalogo.constants';
import {
  ModoDoServico,
  type LinhaDeRegraDeRenovacao,
  type LinhaNaRenovacao,
  type MudancasDaRenovacao,
  type RegraDeRenovacao,
  type RegrasDeRenovacao,
  type ServicoNaRenovacao,
} from '@/types/alertas';

/**
 * Regra de renovação (US-0098): o prazo da renovação vem da linha de serviço, e o serviço pode ter
 * regra própria por cima. Sem regra gravada vale o de hoje: linha Projetos ligada com 45 dias,
 * Governo e Fomento desligadas, serviço segue a linha. Projeto sem serviço do catálogo, ou com a chave
 * antiga, segue os 45 dias (decisão 5). Espelho de `prazo_da_renovacao_do_servico` no banco
 * (20261205100000).
 */

export const PRAZO_PADRAO_DA_RENOVACAO = JANELA_DA_RENOVACAO_DIAS;
export const DIAS_MINIMOS_DA_RENOVACAO = 1;
export const DIAS_MAXIMOS_DA_RENOVACAO = 365;

export const SEM_REGRAS: RegrasDeRenovacao = { linhas: {}, servicos: {} };

interface LinhaDoCatalogo {
  id: string;
  name?: string;
  portfolio: PortfolioDaLinha | null | undefined;
  isActive?: boolean;
  sortOrder?: number;
}

interface ServicoDoCatalogo {
  id: string;
  name?: string;
  serviceLineId: string | null;
  desativado?: boolean;
}

/** O padrão da linha sem regra gravada, pela marca do portfólio (não pelo nome). */
export function regraPadraoDaLinha(portfolio: PortfolioDaLinha | null | undefined): RegraDeRenovacao {
  return segueALinhaProjetos(portfolio) ? { ligada: true, dias: PRAZO_PADRAO_DA_RENOVACAO } : { ligada: false, dias: null };
}

export function regraDaLinha(linha: LinhaDoCatalogo, regras: RegrasDeRenovacao): RegraDeRenovacao {
  return regras.linhas[linha.id] ?? regraPadraoDaLinha(linha.portfolio);
}

const prazoDaRegra = (regra: RegraDeRenovacao) => (regra.ligada ? regra.dias : null);

/** O prazo da renovação do projeto pelo serviço dele, em dias antes do fim; nulo = desligada. */
export function prazoDaRenovacao(
  serviceLine: string | null | undefined,
  services: readonly ServicoDoCatalogo[],
  lines: readonly LinhaDoCatalogo[],
  regras: RegrasDeRenovacao,
): number | null {
  const servico = serviceLine ? services.find((s) => s.id === serviceLine) : undefined;
  if (!servico) return PRAZO_PADRAO_DA_RENOVACAO;
  const propria = regras.servicos[servico.id];
  if (propria) return prazoDaRegra(propria);
  const linha = lines.find((l) => l.id === servico.serviceLineId);
  return linha ? prazoDaRegra(regraDaLinha(linha, regras)) : PRAZO_PADRAO_DA_RENOVACAO;
}

/** As linhas de `regras_de_renovacao` como a tela usa: por linha e por serviço. */
export function regrasDasLinhas(linhas: readonly LinhaDeRegraDeRenovacao[]): RegrasDeRenovacao {
  const regras: RegrasDeRenovacao = { linhas: {}, servicos: {} };
  for (const l of linhas) {
    const regra = { ligada: l.ligada, dias: l.dias };
    if (l.service_id) regras.servicos[l.service_id] = regra;
    else if (l.service_line_id) regras.linhas[l.service_line_id] = regra;
  }
  return regras;
}

/** Dias digitados, inteiros e até o máximo; vazio vira 0 enquanto digita (o campo corrige ao sair). */
export function diasDigitados(valor: string): number {
  const dias = Math.trunc(Number(valor));
  return Number.isFinite(dias) ? Math.min(DIAS_MAXIMOS_DA_RENOVACAO, Math.max(0, dias)) : 0;
}

function modoDoServico(propria: RegraDeRenovacao | undefined): ModoDoServico {
  if (!propria) return ModoDoServico.LINHA;
  return propria.ligada ? ModoDoServico.PROPRIO : ModoDoServico.DESLIGADO;
}

function servicoNoFormulario(servico: ServicoDoCatalogo, regras: RegrasDeRenovacao, diasDaLinha: number): ServicoNaRenovacao {
  const propria = regras.servicos[servico.id];
  return { servicoId: servico.id, nome: servico.name ?? '', modo: modoDoServico(propria), dias: propria?.dias ?? diasDaLinha };
}

const porOrdem = (a: LinhaDoCatalogo, b: LinhaDoCatalogo) =>
  (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR');

/** A regra na tela: as linhas ativas, cada uma com os serviços que não estão desativados. */
export function formularioDaRenovacao(
  lines: readonly LinhaDoCatalogo[],
  services: readonly ServicoDoCatalogo[],
  regras: RegrasDeRenovacao,
): LinhaNaRenovacao[] {
  return [...lines]
    .filter((l) => l.isActive !== false)
    .sort(porOrdem)
    .map((linha) => {
      const regra = regraDaLinha(linha, regras);
      const dias = regra.dias ?? PRAZO_PADRAO_DA_RENOVACAO;
      const servicos = services
        .filter((s) => s.serviceLineId === linha.id && !s.desativado)
        .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR'))
        .map((s) => servicoNoFormulario(s, regras, dias));
      return { linhaId: linha.id, nome: linha.name ?? '', ligada: regra.ligada, dias, servicos };
    });
}

const diasValidos = (dias: number) => dias >= DIAS_MINIMOS_DA_RENOVACAO && dias <= DIAS_MAXIMOS_DA_RENOVACAO;

function servicoMudou(atual: ServicoNaRenovacao, salvo: ServicoNaRenovacao | undefined): boolean {
  if (!salvo || atual.modo !== salvo.modo) return true;
  return atual.modo === ModoDoServico.PROPRIO && atual.dias !== salvo.dias;
}

function mudancaDoServico(atual: ServicoNaRenovacao, salvo: ServicoNaRenovacao | undefined, mudancas: MudancasDaRenovacao) {
  if (!servicoMudou(atual, salvo)) return;
  if (atual.modo === ModoDoServico.LINHA) {
    mudancas.voltarALinha.push(atual.servicoId);
    return;
  }
  const ligada = atual.modo === ModoDoServico.PROPRIO;
  mudancas.gravar.push({ service_line_id: null, service_id: atual.servicoId, ligada, dias: ligada ? atual.dias : null });
}

const linhaMudou = (atual: LinhaNaRenovacao, salvo: LinhaNaRenovacao | undefined) =>
  !salvo || atual.ligada !== salvo.ligada || atual.dias !== salvo.dias;

/** Só o que mudou em relação ao salvo: linhas e serviços com regra nova, e serviços que voltam à linha. */
export function mudancasDaRenovacao(atual: readonly LinhaNaRenovacao[], salvo: readonly LinhaNaRenovacao[]): MudancasDaRenovacao {
  const mudancas: MudancasDaRenovacao = { gravar: [], voltarALinha: [] };
  for (const linha of atual) {
    const antes = salvo.find((l) => l.linhaId === linha.linhaId);
    if (linhaMudou(linha, antes)) {
      // Desligada, guarda o prazo para quando religar (se ele for válido).
      const dias = linha.ligada || diasValidos(linha.dias) ? linha.dias : null;
      mudancas.gravar.push({ service_line_id: linha.linhaId, service_id: null, ligada: linha.ligada, dias });
    }
    linha.servicos.forEach((servico) => mudancaDoServico(servico, antes?.servicos.find((s) => s.servicoId === servico.servicoId), mudancas));
  }
  return mudancas;
}

/** Dias fora de 1 a 365 numa regra ligada: o banco recusaria. */
export function temPrazoInvalido(linhas: readonly LinhaNaRenovacao[]): boolean {
  const servicoInvalido = (s: ServicoNaRenovacao) => s.modo === ModoDoServico.PROPRIO && !diasValidos(s.dias);
  return linhas.some((l) => (l.ligada && !diasValidos(l.dias)) || l.servicos.some(servicoInvalido));
}

/** Rótulos do controle do serviço na tela. */
export const OPCOES_DO_SERVICO: { valor: ModoDoServico; rotulo: string }[] = [
  { valor: ModoDoServico.LINHA, rotulo: 'Segue a linha' },
  { valor: ModoDoServico.PROPRIO, rotulo: 'Próprio' },
  { valor: ModoDoServico.DESLIGADO, rotulo: 'Desligado' },
];
