import { AbaDosAlertas, AreaDoAlerta, AvisoDaConta, type AlertaDaConta, type DefinicaoDoAviso } from '@/types/alertas';

/** Os avisos da conta na ordem da tela (US-0073). O padrão de cada um vem do banco (`alerta_padrao`). */
export const AVISOS: readonly DefinicaoDoAviso[] = [
  { aviso: AvisoDaConta.NF_A_EMITIR, nome: 'NF a emitir', quando: '3 dias antes e no dia', area: AreaDoAlerta.PROJETOS, responsavel: 'Gestor do projeto' },
  { aviso: AvisoDaConta.PAGAMENTO_PREVISTO, nome: 'Pagamento previsto', quando: 'no dia do pagamento', area: AreaDoAlerta.PROJETOS, responsavel: 'Gestor do projeto' },
  { aviso: AvisoDaConta.RENOVACAO_DO_PROJETO, nome: 'Renovação do projeto', quando: 'no dia em que entra no prazo', area: AreaDoAlerta.PROJETOS, responsavel: 'Gestor do projeto' },
  { aviso: AvisoDaConta.FECHAMENTO_DO_PONTO, nome: 'Fechamento do ponto', quando: '3 últimos dias do mês', area: AreaDoAlerta.PONTO, responsavel: null },
  { aviso: AvisoDaConta.AJUSTE_DE_PONTO_PARADO, nome: 'Ajuste de ponto parado', quando: 'pendente há 2 dias', area: AreaDoAlerta.PONTO, responsavel: null },
  { aviso: AvisoDaConta.EMPRESA_PARA_RETOMAR, nome: 'Empresa para retomar', quando: 'no dia marcado em "Não agora"', area: AreaDoAlerta.COMERCIAL, responsavel: 'Responsável da oportunidade' },
  { aviso: AvisoDaConta.EMPRESA_ACOMPANHADA, nome: 'Mudança em empresa acompanhada', quando: 'porte, situação, regime ou sócio', area: AreaDoAlerta.COMERCIAL, responsavel: 'Responsáveis' },
];

export function definicaoDoAviso(aviso: AvisoDaConta): DefinicaoDoAviso {
  return AVISOS.find((d) => d.aviso === aviso) ?? AVISOS[0];
}

/** Os avisos na ordem da tela, a partir do que o banco devolveu. */
export function emOrdem(alertas: AlertaDaConta[]): AlertaDaConta[] {
  return AVISOS.map((d) => alertas.find((a) => a.aviso === d.aviso)).filter((a): a is AlertaDaConta => !!a);
}

function mesmoConjunto(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** O aviso mudou em relação ao salvo: só os que mudaram são gravados (os outros seguem no padrão). */
export function avisoMudou(atual: AlertaDaConta, salvo: AlertaDaConta | undefined): boolean {
  if (!salvo) return true;
  return (
    atual.ligado !== salvo.ligado ||
    atual.horario !== salvo.horario ||
    atual.responsavel !== salvo.responsavel ||
    !mesmoConjunto(atual.perfis, salvo.perfis)
  );
}

/** As abas da tela, na ordem (Victor, 05/12/2026). */
export const ABAS_DOS_ALERTAS: readonly { valor: AbaDosAlertas; rotulo: string }[] = [
  { valor: AbaDosAlertas.TIMESHEET, rotulo: 'Timesheet' },
  { valor: AbaDosAlertas.AVISOS, rotulo: 'Avisos automáticos' },
  { valor: AbaDosAlertas.RENOVACAO, rotulo: 'Prazo da renovação' },
];

/** A aba pedida em `?aba=`; sem ela, ou com valor desconhecido, Timesheet. */
export function lerAbaDosAlertas(params: URLSearchParams): AbaDosAlertas {
  const pedida = params.get('aba');
  return ABAS_DOS_ALERTAS.find((a) => a.valor === pedida)?.valor ?? AbaDosAlertas.TIMESHEET;
}

/** Os parâmetros de uma aba; Timesheet é a padrão e não aparece na URL. */
export function parametrosDaAbaDosAlertas(aba: AbaDosAlertas): URLSearchParams {
  const params = new URLSearchParams();
  if (aba !== AbaDosAlertas.TIMESHEET) params.set('aba', aba);
  return params;
}
