import { PASSOS_DO_INICIAL } from '@/lib/configuracoes/configuracaoInicial';
import { cn } from '@/lib/utils';
import type { IndicadorDePassosProps } from '@/types/configuracaoInicial';

/** Os quatro passos em barras: os feitos e o atual acesos (US-0067). */
export function IndicadorDePassos(props: IndicadorDePassosProps) {
  const { atual } = props;
  const indiceAtual = PASSOS_DO_INICIAL.findIndex((p) => p.passo === atual);
  return (
    <ol aria-label="Passos" className="m-0 flex list-none gap-1.5 p-0">
      {PASSOS_DO_INICIAL.map((p, i) => (
        <li
          key={p.passo}
          aria-current={i === indiceAtual ? 'step' : undefined}
          className={cn('flex flex-1 flex-col gap-1.5 text-xs text-muted-foreground', i === indiceAtual && 'font-semibold text-foreground')}
        >
          <span aria-hidden className={cn('h-1 rounded bg-muted', i <= indiceAtual && 'bg-primary')} />
          {p.rotulo}
        </li>
      ))}
    </ol>
  );
}
