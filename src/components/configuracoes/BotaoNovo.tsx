import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type { BotaoNovoProps } from '@/types/configuracaoUi';

/** "+ Novo …" sempre no mesmo lugar e do mesmo jeito: à direita da primeira linha da tela, verde, com o rótulo inteiro (US-0069, releitura; 02/12/2026). */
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
