import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type { BarraDeSalvarProps } from '@/types/configuracaoUi';

/**
 * Salvar e Descartar na barra do topo, só quando há alteração (US-0069). Todas as telas de
 * Configurações salvam do mesmo lugar e do mesmo jeito.
 */
export function BarraDeSalvar(props: BarraDeSalvarProps) {
  const { sujo, salvando = false, onSalvar, onDescartar, vigencia, rotuloSalvar = 'Salvar' } = props;
  if (!sujo && !salvando) return null;
  return (
    <AcoesDaPagina>
      {vigencia}
      <Button type="button" variant="ghost" size="sm" onClick={onDescartar} disabled={salvando}>
        Descartar
      </Button>
      <Button type="button" size="sm" onClick={onSalvar} disabled={salvando}>
        {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
        {rotuloSalvar}
      </Button>
    </AcoesDaPagina>
  );
}
