import type { PilulaNeutraProps } from '@/types/alertas';

/** Pílula neutra das telas de Alertas: fuso, "Consulta diária", "Cada pessoa". */
export function PilulaNeutra(props: PilulaNeutraProps) {
  const { children } = props;
  return (
    <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{children}</span>
  );
}
