import { prospectCompanyService } from '@/services/prospectCompanyService';
import { saveCompanyReceita } from '@/services/receitaService';
import type { CompanyPrefill } from '@/types/cnpjLookup';
import type { ProspectCompanyDB } from '@/types/prospect';

/**
 * Empresa atendida que ainda não está no Pulse (US-0062): nasce com o que o seletor já sabe (nome, CNPJ,
 * segmento, cliente) e o retrato da Receita, quando veio de consulta de CNPJ. Como na importação, sem o
 * retrato a empresa existe e a ficha oferece "Atualizar".
 */
export async function cadastrarEmpresaAtendida(prefill: CompanyPrefill, tenantId: string, employeeId: string): Promise<ProspectCompanyDB> {
  const empresa = await prospectCompanyService.create(
    { name: prefill.name, cnpj: prefill.cnpj ?? null, segment: prefill.segment ?? null, client_id: prefill.client_id ?? null },
    tenantId,
    employeeId,
  );
  if (prefill.receita) await saveCompanyReceita(empresa.id, prefill.receita).catch(() => undefined);
  return empresa;
}
