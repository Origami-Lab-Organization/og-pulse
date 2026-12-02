import { useState } from 'react';
import { FileText, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarraDaLista } from '@/components/layout/BarraDaLista';
import { useAbrirPdfDoDas, useGuiasDoDas, usePrimeiroAnoDoDas } from '@/hooks/useImpostos';
import { anosDasGuias, dataBr, moeda, percentual, rotuloDaApuracao } from '@/lib/financeiro/impostos';
import type { GuiasDoDasProps, LinhaDoDasProps } from '@/types/impostos';

/** Os DAS lançados no ano, um por apuração, com o PDF quando houver (US-0072). */

const ANO_ATUAL = new Date().getFullYear();

function LinhaDoDas({ das, podeEditar, onEditar }: LinhaDoDasProps) {
  const abrirPdf = useAbrirPdfDoDas();
  return (
    <TableRow>
      <TableCell className="font-medium">{rotuloDaApuracao(das.apuracao)}</TableCell>
      <TableCell className="font-mono tabular-nums text-muted-foreground">{dataBr(das.vencimento)}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{moeda(das.receitaBruta)}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{moeda(das.valor)}</TableCell>
      <TableCell className="text-right font-mono font-semibold tabular-nums">{percentual(das.aliquotaEfetiva)}</TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          {das.pdfPath && (
            <Button variant="ghost" size="sm" className="h-8 text-primary" onClick={() => abrirPdf(das.pdfPath!)}>
              <FileText className="h-4 w-4" />
              PDF
            </Button>
          )}
          {podeEditar && (
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Corrigir ${rotuloDaApuracao(das.apuracao)}`} onClick={() => onEditar(das)}>
              <Pencil className="h-4 w-4" />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

export function GuiasDoDas(props: GuiasDoDasProps) {
  const [ano, setAno] = useState(ANO_ATUAL);
  const { data: guias = [], isLoading } = useGuiasDoDas(ano);
  const { data: primeiro = null } = usePrimeiroAnoDoDas();
  const anos = anosDasGuias(primeiro, ANO_ATUAL);
  return (
    <CartaoDeConfiguracao titulo="Guias do DAS" semRecuo comAcoesDaPagina>
      <BarraDaLista className="border-b px-4 py-2.5">
        <Select value={String(ano)} onValueChange={(v) => setAno(Number(v))}>
          <SelectTrigger className="h-9 w-24 font-mono" aria-label="Ano">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {anos.map((a) => (
              <SelectItem key={a} value={String(a)} className="font-mono">
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </BarraDaLista>
      {isLoading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Apuração</TableHead>
              <TableHead className="w-32">Vencimento</TableHead>
              <TableHead className="text-right">Receita bruta</TableHead>
              <TableHead className="text-right">DAS</TableHead>
              <TableHead className="w-28 text-right">Alíquota</TableHead>
              <TableHead className="w-36" aria-label="Ações" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {guias.length === 0 && <LinhaVazia colunas={6} texto={`Nenhum DAS em ${ano}`} />}
            {guias.map((das) => (
              <LinhaDoDas key={das.id} das={das} {...props} />
            ))}
          </TableBody>
        </Table>
      )}
    </CartaoDeConfiguracao>
  );
}
