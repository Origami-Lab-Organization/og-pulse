import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type { BotaoNovoProps } from '@/types/configuracaoUi';

/** "+ Novo …" sempre no mesmo lugar e do mesmo jeito: a barra do topo, verde, com o rótulo inteiro (US-0069, releitura). */
export function BotaoNovo(props: BotaoNovoProps) {
  const { rotulo, onClick, disabled } = props;
  return (
    <AcoesDaPagina>
      <Button type="button" size="sm" onClick={onClick} disabled={disabled}>
        <Plus className="h-4 w-4" />
        {rotulo}
      </Button>
    </AcoesDaPagina>
  );
}
