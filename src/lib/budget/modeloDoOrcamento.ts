import type { BillingType } from '@/types/service';
import type { ServiceRevenueModel } from '@/types/serviceRevenueModel';
import { FORMULARIO_DA_FORMA } from './modeloDoOrcamento.constants';

/** O formulário do modelo de uma forma só; nulo para o modelo que ainda não tem formulário. */
export function formularioDoModelo(modelo: Pick<ServiceRevenueModel, 'formas'>): BillingType | null {
  return modelo.formas.length === 1 ? FORMULARIO_DA_FORMA[modelo.formas[0]] ?? null : null;
}

/** Os modelos do serviço que dá para orçar hoje: ativos (ou o já escolhido) e com formulário. */
export function modelosOrcaveis(modelos: readonly ServiceRevenueModel[], serviceId: string, escolhido = ''): ServiceRevenueModel[] {
  return modelos.filter((m) => m.serviceId === serviceId && (m.isActive || m.id === escolhido) && formularioDoModelo(m) != null);
}
