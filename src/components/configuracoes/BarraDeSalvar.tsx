import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type { BarraDeSalvarProps } from '@/types/configuracaoUi';

/**
 * Salvar sempre no mesmo lugar: à direita da primeira linha da tela (US-0069; 02/12/2026). O botão fica visível o tempo todo e
 * só ativa com alteração; Descartar e a vigência aparecem junto com a alteração. Antes o Salvar
 * também sumia sem alteração, e redigitar o valor salvo fazia o botão desaparecer na mão da pessoa.
 */
export function BarraDeSalvar(props: BarraDeSalvarProps) {
  const { sujo, salvando = false, bloqueado = false, onSalvar, onDescartar, vigencia, rotuloSalvar = 'Salvar' } = props;
  const comAlteracao = sujo || salvando;
  return (
    <AcoesDaPagina>
      {comAlteracao && vigencia}
      {comAlteracao && (
        <Button type="button" variant="ghost" size="sm" onClick={onDescartar} disabled={salvando}>
          Descartar
        </Button>
      )}
      <Button type="button" size="sm" onClick={onSalvar} disabled={!sujo || bloqueado || salvando}>
        {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
        {rotuloSalvar}
      </Button>
    </AcoesDaPagina>
  );
}
