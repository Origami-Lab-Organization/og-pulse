import { versaoVigenteEm } from '@/lib/financialSettingsVigencia';
import type { PayrollProfile } from '@/types/payrollProfile';

/**
 * A versão dos encargos que valia numa data (US-0070): a de maior início que não passa dela, como
 * em `payroll_profile_at`. A tela de Encargos parte dela ao escolher "Vale a partir de": salvar
 * numa data grava aquela versão, e gravar os valores de outra (os de hoje) apagaria alíquotas
 * que só valem naquela data.
 */
export function encargosVigentesEm(versoes: readonly PayrollProfile[], data: string): PayrollProfile | null {
  const vigente = versaoVigenteEm(
    versoes.map((versao) => ({ effective_from: versao.effectiveFrom, versao })),
    data,
  );
  return vigente?.versao ?? null;
}

/**
 * O ponto de partida do formulário na vigência escolhida: a versão daquela data; sem versão
 * gravada nela (conta sem versões), os encargos de hoje.
 */
export function baseDosEncargos(
  versoes: readonly PayrollProfile[],
  vigencia: string,
  deHoje: PayrollProfile | undefined,
): PayrollProfile | null {
  return encargosVigentesEm(versoes, vigencia) ?? deHoje ?? null;
}
