import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { totalQueDeixouDeSerRecebido } from '@/lib/canceladosDoPortfolio';
import type { LinhaDoCancelado, PortfolioCanceladosProps } from '@/types/canceladosDoPortfolio';

const TRACO = '—';
const dinheiro = (valor: number, ocultar: boolean) => (ocultar ? '•••••' : formatCurrency(valor));

function Cabecalho(props: { mostraValores: boolean }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead>Projeto</TableHead>
        <TableHead>Cliente</TableHead>
        <TableHead>Linha</TableHead>
        <TableHead>Serviço</TableHead>
        <TableHead>Data</TableHead>
        <TableHead>Quem cancelou</TableHead>
        <TableHead>Motivo</TableHead>
        {props.mostraValores && <TableHead className="text-right">Deixou de ser recebido</TableHead>}
      </TableRow>
    </TableHeader>
  );
}

function Linha(props: { linha: LinhaDoCancelado; mostraValores: boolean; hideValues: boolean; onAbrir: (id: string) => void }) {
  const { linha, mostraValores, hideValues, onAbrir } = props;
  return (
    <TableRow className="cursor-pointer" onClick={() => onAbrir(linha.id)}>
      <TableCell className="font-medium text-foreground">{linha.projeto}</TableCell>
      <TableCell>{linha.cliente}</TableCell>
      <TableCell>{linha.linha ?? TRACO}</TableCell>
      <TableCell>{linha.servico ?? TRACO}</TableCell>
      <TableCell className="font-mono tabular-nums">{formatDate(linha.data)}</TableCell>
      <TableCell>{linha.quemCancelou ?? TRACO}</TableCell>
      <TableCell>{linha.motivo ?? TRACO}</TableCell>
      {mostraValores && (
        <TableCell className="text-right font-mono tabular-nums">
          {dinheiro(linha.valorQueDeixouDeSerRecebido ?? 0, hideValues)}
        </TableCell>
      )}
    </TableRow>
  );
}

function Rodape(props: { linhas: LinhaDoCancelado[]; hideValues: boolean }) {
  return (
    <TableFooter>
      <TableRow>
        <TableCell colSpan={7} className="font-semibold">Total</TableCell>
        <TableCell className="text-right font-mono font-semibold tabular-nums">
          {dinheiro(totalQueDeixouDeSerRecebido(props.linhas), props.hideValues)}
        </TableCell>
      </TableRow>
    </TableFooter>
  );
}

/**
 * A aba "Cancelados" do Portfólio (US-0095, cenário 4): os projetos cancelados no ano escolhido,
 * com quem cancelou e o motivo. O valor que deixou de ser recebido (parcelas não emitidas) e o total
 * do rodapé só com `financeiro:ler`.
 */
export function PortfolioCancelados(props: PortfolioCanceladosProps) {
  const { linhas, mostraValores, hideValues, isLoading } = props;
  const navigate = useNavigate();
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (linhas.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nenhum projeto cancelado no ano</p>;
  const abrir = (id: string) => navigate(`/projects/${encodeURIComponent(id)}`);
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table aria-label="Projetos cancelados">
        <Cabecalho mostraValores={mostraValores} />
        <TableBody>
          {linhas.map((linha) => (
            <Linha key={linha.id} linha={linha} mostraValores={mostraValores} hideValues={hideValues} onAbrir={abrir} />
          ))}
        </TableBody>
        {mostraValores && <Rodape linhas={linhas} hideValues={hideValues} />}
      </Table>
    </div>
  );
}
