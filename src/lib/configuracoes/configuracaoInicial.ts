import { FORMA_DE_RECEITA } from '@/lib/formasDeReceita.constants';
import { PassoDaConfiguracaoInicial } from '@/types/configuracaoInicial';
import type { ContractType } from '@/types/employee';
import type { FormaDeReceita } from '@/types/serviceRevenueModel';

/** Os passos da configuração inicial, na ordem (US-0067). O resumo vem depois, sem barra. */
export const PASSOS_DO_INICIAL: readonly { passo: PassoDaConfiguracaoInicial; rotulo: string }[] = [
  { passo: PassoDaConfiguracaoInicial.EMPRESA, rotulo: 'Empresa' },
  { passo: PassoDaConfiguracaoInicial.ALIQUOTA, rotulo: 'Alíquota do mês' },
  { passo: PassoDaConfiguracaoInicial.TIME, rotulo: 'Você no time' },
  { passo: PassoDaConfiguracaoInicial.SERVICOS, rotulo: 'O que vocês vendem' },
];

const ORDEM: readonly PassoDaConfiguracaoInicial[] = [...PASSOS_DO_INICIAL.map((p) => p.passo), PassoDaConfiguracaoInicial.RESUMO];

export function proximoPasso(atual: PassoDaConfiguracaoInicial): PassoDaConfiguracaoInicial {
  return ORDEM[Math.min(ORDEM.indexOf(atual) + 1, ORDEM.length - 1)];
}

export function passoAnterior(atual: PassoDaConfiguracaoInicial): PassoDaConfiguracaoInicial {
  return ORDEM[Math.max(ORDEM.indexOf(atual) - 1, 0)];
}

/** A forma de cobrança como o dono fala dela (protótipo aprovado). */
export const ROTULO_DA_COBRANCA: Record<FormaDeReceita, string> = {
  [FORMA_DE_RECEITA.ESCOPO_FIXO]: 'Escopo fechado',
  [FORMA_DE_RECEITA.PERCENTUAL]: 'Êxito',
  [FORMA_DE_RECEITA.POR_HORA]: 'Por hora',
  [FORMA_DE_RECEITA.INDICACAO]: 'Indicação',
  [FORMA_DE_RECEITA.CORTESIA]: 'Cortesia',
};

/** Rótulo do valor mensal conforme o vínculo. */
export const ROTULO_DO_VALOR: Record<ContractType, string> = {
  CLT: 'Salário mensal',
  MENOR_APRENDIZ: 'Salário mensal',
  SOCIO: 'Pró-labore mensal',
  PJ: 'Valor mensal do contrato',
  ESTAGIO: 'Bolsa-auxílio mensal',
};

/** Mês corrente por extenso, para "Alíquota efetiva de dezembro". */
export function mesPorExtenso(hoje: Date = new Date()): string {
  return hoje.toLocaleDateString('pt-BR', { month: 'long' });
}
