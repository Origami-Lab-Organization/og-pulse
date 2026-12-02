import { Progress } from '@/components/ui/progress';
import type { DetalheProps, LinhaDoCartaoProps, MedidorProps } from '@/types/painelDaConta';

/** Uma linha dos cartões do painel (US-0068): texto à esquerda, ação ou pílula à direita. */
export function LinhaDoCartao(props: Readonly<LinhaDoCartaoProps>) {
  const { children, acao } = props;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-4 py-2.5 text-sm first:border-t-0">
      <span className="min-w-0 flex-[1_1_200px]">{children}</span>
      {acao}
    </div>
  );
}

export function Detalhe(props: Readonly<DetalheProps>) {
  return <span className="text-xs text-muted-foreground"> · {props.children}</span>;
}

export function NadaPendente() {
  return <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nada pendente</p>;
}

/** Número grande, o total ao lado e a barra. */
export function Medidor(props: Readonly<MedidorProps>) {
  const { valor, total, rotulo } = props;
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-baseline gap-2">
        <span className="font-mono text-2xl font-semibold tabular-nums">{valor}</span>
        <span className="text-muted-foreground">{rotulo}</span>
      </p>
      <Progress className="h-2" value={total ? (valor / total) * 100 : 0} aria-label={`${valor} ${rotulo}`} />
    </div>
  );
}
