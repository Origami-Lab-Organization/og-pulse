import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { FonteComCusto } from '@/types/custoDaHora';

/**
 * Leitura com custo/hora (US-0086, ADR-0059): pela view, nunca pela tabela. Sem o genérico do
 * schema porque as views ainda não estão nos tipos gerados; quem chama tipa a linha.
 */
export function leituraComCusto(fonte: FonteComCusto) {
  return (supabase as unknown as SupabaseClient).from(fonte);
}
