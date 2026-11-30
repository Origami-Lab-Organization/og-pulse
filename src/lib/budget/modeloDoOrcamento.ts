import type { BillingType } from '@/types/service';
import type { ServiceRevenueModel } from '@/types/serviceRevenueModel';
import { COMBINADOS_COM_FORMULARIO, FORMULARIO_DA_FORMA } from './modeloDoOrcamento.constants';

const mesmasFormas = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((f) => b.includes(f));

/** O formulário do modelo; nulo para o modelo que ainda não tem formulário. */
export function formularioDoModelo(modelo: Pick<ServiceRevenueModel, 'formas'>): BillingType | null {
  if (modelo.formas.length === 1) return FORMULARIO_DA_FORMA[modelo.formas[0]] ?? null;
  return COMBINADOS_COM_FORMULARIO.find((c) => mesmasFormas(c.formas, modelo.formas))?.formulario ?? null;
}

/** O modelo junta o percentual a outra forma (ex.: escopo fixo + percentual, US-0060). */
export const combinaPercentual = (modelo: Pick<ServiceRevenueModel, 'formas'> | undefined): boolean =>
  !!modelo && modelo.formas.length > 1 && modelo.formas.includes('success_fee');

/** Os modelos do serviço que dá para orçar hoje: ativos (ou o já escolhido) e com formulário. */
export function modelosOrcaveis(modelos: readonly ServiceRevenueModel[], serviceId: string, escolhido = ''): ServiceRevenueModel[] {
  return modelos.filter((m) => m.serviceId === serviceId && (m.isActive || m.id === escolhido) && formularioDoModelo(m) != null);
}
