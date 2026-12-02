import { supabase } from '@/integrations/supabase/client';
import { anoMaisAntigo, anoMaisRecente } from '@/lib/layout/seletorDeAno';
import type { AnosComDado } from '@/types/layout';

/**
 * O primeiro e o último ano em que a conta tem dado, para o seletor de ano (US-0081). Cada
 * extremo é uma consulta de uma linha (ordenada, `limit 1`): não traz a tabela inteira.
 */

type Resposta<T> = { data: T | null; error: unknown };

function valor<T>(r: Resposta<T>): T | null {
  if (r.error) throw r.error;
  return r.data;
}

/** Projetos: do começo do mais antigo ao fim do que termina por último. */
async function dosProjetos(tenantId: string): Promise<AnosComDado> {
  const [inicio, fim] = await Promise.all([
    supabase.from('projects').select('start_date').eq('tenant_id', tenantId).order('start_date', { ascending: true }).limit(1).maybeSingle(),
    supabase.from('projects').select('end_date').eq('tenant_id', tenantId).not('end_date', 'is', null).order('end_date', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return { primeiro: anoMaisAntigo([valor(inicio)?.start_date]), ultimo: anoMaisRecente([valor(fim)?.end_date]) };
}

/** Alocação em atividades internas (`activity_employee_months`), que vai por ano e mês. */
async function dasAtividades(tenantId: string): Promise<AnosComDado> {
  const extremo = (crescente: boolean) =>
    supabase.from('activity_employee_months').select('year').eq('tenant_id', tenantId).order('year', { ascending: crescente }).limit(1).maybeSingle();
  const [primeiro, ultimo] = await Promise.all([extremo(true), extremo(false)]);
  return { primeiro: valor(primeiro)?.year ?? null, ultimo: valor(ultimo)?.year ?? null };
}

export const anosComDadoService = {
  dosProjetos,

  /** Alocação planejada: projetos (do início ao fim) e atividades internas, juntos. */
  async daAlocacao(tenantId: string): Promise<AnosComDado> {
    const [projetos, atividades] = await Promise.all([dosProjetos(tenantId), dasAtividades(tenantId)]);
    return {
      primeiro: anoMaisAntigo([projetos.primeiro, atividades.primeiro]),
      ultimo: anoMaisRecente([projetos.ultimo, atividades.ultimo]),
    };
  },
};
