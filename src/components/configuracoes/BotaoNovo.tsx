import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type { BotaoNovoProps } from '@/types/configuracaoUi';

/** "+ Novo …" sempre no mesmo lugar: a barra do topo (US-0069). */
export function BotaoNovo(props: BotaoNovoProps) {
  const { rotulo, onClick, disabled } = props;
  return (
    <AcoesDaPagina>
      <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={disabled}>
        <Plus className="h-4 w-4" />
        {rotulo}
      </Button>
    </AcoesDaPagina>
  );
}
