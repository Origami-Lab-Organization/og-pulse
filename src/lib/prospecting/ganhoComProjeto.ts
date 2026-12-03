import { validateCNPJ } from '@/lib/masks';
import type {
  CnpjDeFaturamentoDoProjeto,
  DatasDaParcela,
  DecisoesDoProjeto,
  ParcelaDoGanho,
} from '@/types/ganhoComProjeto';

/**
 * As regras do diálogo do Ganho que cria o projeto (US-0093). O banco confere as mesmas
 * (`registrar_ganho_com_projeto`); aqui elas só travam o botão antes da ida.
 */

const soDigitos = (texto: string | null | undefined) => (texto ?? '').replace(/\D/g, '');

/** As datas que o orçamento sugere, para a pessoa confirmar ou mudar. */
export function datasSugeridas(parcelas: ParcelaDoGanho[]): DatasDaParcela[] {
  return parcelas.map(({ vencimento, emissao }) => ({ vencimento, emissao }));
}

/** O CNPJ da matriz, que vem preenchido; inválido ou ausente, o campo começa vazio. */
export function cnpjSugerido(cnpjDaEmpresa: string | null | undefined): string {
  const digitos = soDigitos(cnpjDaEmpresa);
  return validateCNPJ(digitos) ? digitos : '';
}

/** Cada parcela com as duas datas, e a emissão da NF até o vencimento. */
export function datasConfirmadas(datas: DatasDaParcela[], quantas: number): boolean {
  if (datas.length !== quantas) return false;
  return datas.every((d) => !!d.vencimento && !!d.emissao && d.emissao <= d.vencimento);
}

/** O CNPJ preenchido precisa dos dígitos certos; vazio só se a pessoa deixa pendente. */
export function cnpjInvalido(cnpj: string): boolean {
  const digitos = soDigitos(cnpj);
  return digitos.length > 0 && !validateCNPJ(digitos);
}

export function cnpjAceito(decisoes: Pick<DecisoesDoProjeto, 'cnpj' | 'cnpjConfirmado'>): boolean {
  if (cnpjInvalido(decisoes.cnpj)) return false;
  return !decisoes.cnpjConfirmado || soDigitos(decisoes.cnpj).length === 14;
}

/** O botão só libera com o GP, as datas de todas as parcelas e o CNPJ em ordem. */
export function projetoPronto(decisoes: DecisoesDoProjeto, parcelas: ParcelaDoGanho[]): boolean {
  return !!decisoes.gpId && datasConfirmadas(decisoes.datas, parcelas.length) && cnpjAceito(decisoes);
}

/** O CNPJ que vai ao banco: só dígitos; vazio vira nulo (o banco sugere o da matriz, pendente). */
export function cnpjParaEnviar(cnpj: string): string | null {
  const digitos = soDigitos(cnpj);
  return digitos.length > 0 ? digitos : null;
}

/** O projeto que nasceu do Ganho fica com a pendência até alguém informar o CNPJ. */
export function cnpjDeFaturamentoPendente(projeto: CnpjDeFaturamentoDoProjeto | null | undefined): boolean {
  return !!projeto?.nasceu_do_ganho && !projeto.cnpj_de_faturamento_confirmado_em;
}

/** Decisões iniciais do diálogo. */
export function decisoesIniciais(cnpjDaEmpresa: string | null | undefined): DecisoesDoProjeto {
  return { gpId: null, datas: [], cnpj: cnpjSugerido(cnpjDaEmpresa), cnpjConfirmado: false };
}

/** Quem gere muda valor e vencimento; no projeto do Ganho, o valor trava e o financeiro muda a data. */
export function permissoesDaParcela(canManage: boolean, canRegister: boolean, valorTravado?: boolean) {
  const travado = !!valorTravado;
  return {
    valor: canManage && !travado,
    vencimento: canManage || (travado && canRegister),
    apagar: canManage && !travado,
  };
}

/** O que a edição da parcela grava de valor e vencimento: só o que a pessoa pode mudar. */
export function valorEVencimentoDaEdicao(
  pode: { valor: boolean; vencimento: boolean },
  valor: string,
  vencimento: string,
): { value?: number; dueDate?: string } {
  return { ...(pode.valor ? { value: Number(valor) || 0 } : {}), ...(pode.vencimento ? { dueDate: vencimento } : {}) };
}

/** Criar e gerar parcelas: quem gere, fora do projeto do Ganho (lá a quantidade é só por aditivo). */
export function podeCriarParcelas(canManage: boolean, projeto: CnpjDeFaturamentoDoProjeto): boolean {
  return canManage && !projeto.nasceu_do_ganho;
}
