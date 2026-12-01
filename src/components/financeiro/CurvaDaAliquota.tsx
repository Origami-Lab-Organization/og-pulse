import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { useUltimosDas } from '@/hooks/useImpostos';
import { mesCurto, moeda, moedaCurta, percentual, rotuloDaApuracao } from '@/lib/financeiro/impostos';
import type { DicaDaCurvaProps, PontoDaCurva } from '@/types/impostos';

/**
 * Alíquota efetiva e valor do DAS mês a mês (US-0072), nos últimos 12 DAS lançados. Pedido do
 * Victor: as duas medidas no mesmo gráfico, cada escala de um lado — alíquota (linha, à esquerda)
 * e valor (barras, à direita). Marcas diferentes e a legenda dizem qual é qual, além da cor.
 */

const MESES_NA_CURVA = 12;
const COR_ALIQUOTA = 'hsl(var(--chart-1))';
const COR_VALOR = 'hsl(var(--chart-2))';
const TINTA_DO_EIXO = 'hsl(var(--muted-foreground))';
const GRADE = 'hsl(var(--border))';

function DicaDaCurva({ active, payload }: DicaDaCurvaProps) {
  const ponto = active ? payload?.[0]?.payload : undefined;
  if (!ponto) return null;
  return (
    <div className="grid min-w-[180px] gap-1.5 rounded-lg border bg-card px-3 py-2.5 text-xs shadow-md">
      <span className="font-semibold">{rotuloDaApuracao(ponto.mes)}</span>
      <span className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: COR_ALIQUOTA }} />
          Alíquota
        </span>
        <span className="font-mono font-semibold">{percentual(ponto.aliquota)}</span>
      </span>
      <span className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_VALOR }} />
          Valor do DAS
        </span>
        <span className="font-mono font-semibold">{moeda(ponto.valor)}</span>
      </span>
    </div>
  );
}

function Legenda() {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={{ background: COR_ALIQUOTA }} />
        Alíquota (%)
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_VALOR }} />
        Valor do DAS (R$)
      </span>
    </div>
  );
}

export function CurvaDaAliquota() {
  const { data: das = [], isLoading } = useUltimosDas(MESES_NA_CURVA);
  const pontos: PontoDaCurva[] = das.map((d) => ({ mes: d.apuracao, rotulo: mesCurto(d.apuracao), aliquota: d.aliquotaEfetiva, valor: d.valor }));

  return (
    <CartaoDeConfiguracao titulo="Alíquota e valor do DAS" extra={pontos.length > 0 ? <Legenda /> : undefined}>
      {isLoading && <Skeleton className="h-64 w-full" />}
      {!isLoading && pontos.length === 0 && (
        <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">Nenhum DAS lançado</p>
      )}
      {!isLoading && pontos.length > 0 && (
        <div className="h-64" role="img" aria-label={`Alíquota e valor do DAS nos últimos ${pontos.length} meses`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={pontos} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke={GRADE} strokeDasharray="0" />
              <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tick={{ fill: TINTA_DO_EIXO, fontSize: 12 }} />
              <YAxis
                yAxisId="aliquota"
                orientation="left"
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{ fill: TINTA_DO_EIXO, fontSize: 12 }}
                tickFormatter={(v: number) => percentual(v)}
                domain={[0, 'auto']}
              />
              <YAxis
                yAxisId="valor"
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={72}
                tick={{ fill: TINTA_DO_EIXO, fontSize: 12 }}
                tickFormatter={(v: number) => moedaCurta(v)}
                domain={[0, 'auto']}
              />
              <Tooltip content={<DicaDaCurva />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }} />
              <Bar yAxisId="valor" dataKey="valor" fill={COR_VALOR} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Line
                yAxisId="aliquota"
                dataKey="aliquota"
                type="monotone"
                stroke={COR_ALIQUOTA}
                strokeWidth={2}
                dot={{ r: 4, fill: COR_ALIQUOTA, stroke: 'hsl(var(--card))', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: COR_ALIQUOTA, stroke: 'hsl(var(--card))', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </CartaoDeConfiguracao>
  );
}
