import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { RodapeDoPassoProps } from '@/types/configuracaoInicial';

/** Voltar à esquerda; Pular e a ação do passo à direita (US-0067). */
export function RodapeDoPasso(props: RodapeDoPassoProps) {
  const { onVoltar, onPular, onConfirmar, confirmar, podeConfirmar, confirmando } = props;
  return (
    <div className="mt-2 flex items-center gap-2">
      {onVoltar && (
        <Button type="button" variant="ghost" onClick={onVoltar} disabled={confirmando}>
          Voltar
        </Button>
      )}
      <span className="flex-1" />
      {onPular && (
        <Button type="button" variant="ghost" onClick={onPular} disabled={confirmando}>
          Pular
        </Button>
      )}
      <Button type="button" onClick={onConfirmar} disabled={!podeConfirmar || confirmando}>
        {confirmando && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
        {confirmar}
      </Button>
    </div>
  );
}
