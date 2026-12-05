import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { PropsDaNovaOportunidadeDoCliente } from '@/types/oportunidadeDoCliente';

/**
 * "Nova Oportunidade" da empresa cliente (US-0101): "Do zero" leva à Qualificação de hoje; "Já
 * qualificada" abre o formulário com Budget e Timing.
 */
export function NovaOportunidadeDoCliente(props: PropsDaNovaOportunidadeDoCliente) {
  const { onDoZero, onQualificada, secundaria = false } = props;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={secundaria ? 'outline' : 'default'}>
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Nova Oportunidade
          <ChevronDown className="ml-1.5 h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onDoZero && <DropdownMenuItem onSelect={onDoZero}>Do zero</DropdownMenuItem>}
        <DropdownMenuItem onSelect={onQualificada}>Já qualificada</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
