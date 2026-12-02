import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, CircleCheck } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { PainelDaConta } from '@/components/configuracoes/painel/PainelDaConta';
import { useConfiguracaoMinima } from '@/hooks/useConfiguracaoMinima';
import { usePainelDaConta } from '@/hooks/usePainelDaConta';
import { montarKanban } from '@/lib/configuracoes/minimoParaFuncionar';
import { cn } from '@/lib/utils';
import {
  EtapaDoItem,
  type AlternarVisaoProps,
  type CartaoDoItemProps,
  type ColunaDoKanbanProps,
  type ConteudoDaVisaoGeralProps,
  type KanbanDaConfiguracaoProps,
  type VisaoDoPainelProps,
} from '@/types/configuracao';

/**
 * Visão geral das Configurações (US-0065, ADR-0058): um kanban do que falta para a conta
 * funcionar — A configurar, Em andamento, Pronto. "Em andamento" é o item começado que ainda
 * não chegou ao pronto (papel sem valor, serviço sem centro de custo).
 *
 * Sem texto explicativo na tela (padrão do time): as colunas, o número e o atalho bastam. Cada
 * cartão leva à tela do item.
 *
 * Com todos os obrigatórios prontos, a página vira o painel da conta (US-0068); "Ver itens" volta
 * ao kanban. Se um obrigatório deixa de estar pronto, o kanban volta sozinho.
 */

const COR_DA_COLUNA: Record<EtapaDoItem, string> = {
  [EtapaDoItem.A_CONFIGURAR]: 'bg-warning',
  [EtapaDoItem.EM_ANDAMENTO]: 'bg-info',
  [EtapaDoItem.PRONTO]: 'bg-success',
};

function Cartao(props: Readonly<CartaoDoItemProps>) {
  const { estado } = props;
  const pronto = estado.etapa === EtapaDoItem.PRONTO;
  return (
    <Link
      to={estado.item.url}
      className={cn(
        'flex items-center gap-2.5 rounded-lg border bg-card px-3.5 py-3 text-sm transition-colors hover:border-input hover:bg-muted/40',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{estado.item.titulo}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{estado.resumo}</span>
      </span>
      {pronto && estado.padrao && (
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Padrão</span>
      )}
      {pronto && !estado.padrao && <CircleCheck aria-label="Pronto" className="h-4 w-4 text-success" />}
      <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
    </Link>
  );
}

function Coluna(props: Readonly<ColunaDoKanbanProps>) {
  const { coluna } = props;
  return (
    <section aria-label={coluna.titulo} className="flex min-h-[10rem] flex-col gap-2 rounded-xl bg-muted p-3">
      <div className="flex items-center gap-2 px-1 pb-1">
        <span aria-hidden className={cn('h-2 w-2 rounded-full', COR_DA_COLUNA[coluna.etapa])} />
        <h2 className="flex-1 text-sm font-semibold">{coluna.titulo}</h2>
        <span className="font-mono text-xs text-muted-foreground">{coluna.itens.length}</span>
      </div>
      {coluna.itens.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input px-2 py-5 text-center text-sm text-muted-foreground">
          Nada aqui
        </div>
      ) : (
        coluna.itens.map((e) => <Cartao key={e.item.id} estado={e} />)
      )}
    </section>
  );
}

function KanbanDaConfiguracao(props: Readonly<KanbanDaConfiguracaoProps>) {
  const { estado } = props;
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-6 px-6 py-5">
        <div className="min-w-[220px] flex-1">
          <p className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums">
              {estado.prontos} de {estado.obrigatorios}
            </span>
            <span className="text-muted-foreground">para a conta funcionar</span>
          </p>
          <Progress
            className="mt-3 h-2 max-w-[520px]"
            value={estado.obrigatorios ? (estado.prontos / estado.obrigatorios) * 100 : 100}
            aria-label="Configuração mínima"
          />
        </div>
        {estado.contaPronta ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-success-subtle px-3 py-1.5 text-sm font-medium text-success-emphasis">
            <Check aria-hidden className="h-4 w-4" />
            Conta pronta para funcionar
          </span>
        ) : (
          <Button asChild>
            <Link to={estado.pendentes[0].item.url}>
              Continuar · {estado.pendentes[0].item.titulo}
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
        {/* "Ver painel" à direita da primeira linha da tela, e não numa linha só dele (02/12/2026). */}
        <EncaixeDasAcoes />
      </Card>

      <div className="grid items-start gap-3 md:grid-cols-3">
        {montarKanban(estado).map((coluna) => (
          <Coluna key={coluna.etapa} coluna={coluna} />
        ))}
      </div>

      {estado.opcionais.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Opcional</span>
          {estado.opcionais.map((e) => (
            <Button key={e.item.id} asChild variant="outline" size="sm">
              <Link to={e.item.url}>
                {e.item.titulo}
                <span className="text-muted-foreground">· {e.resumo}</span>
              </Link>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function VisaoDoPainel(props: Readonly<VisaoDoPainelProps>) {
  const { data: painel, isLoading, isError } = usePainelDaConta(props.habilitado);
  if (isError) return <p className="text-sm text-destructive">Não foi possível carregar o painel.</p>;
  if (isLoading || !painel) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    );
  }
  return <PainelDaConta painel={painel} />;
}

function AlternarVisao(props: Readonly<AlternarVisaoProps>) {
  const { estado, verItens, onAlternar } = props;
  return (
    <Button variant="outline" size="sm" onClick={onAlternar}>
      {verItens ? 'Ver painel' : `Ver itens · ${estado.prontos} de ${estado.obrigatorios}`}
    </Button>
  );
}

function ConteudoDaVisaoGeral(props: Readonly<ConteudoDaVisaoGeralProps>) {
  const { estado, isLoading, isError, mostraPainel } = props;
  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    );
  }
  if (isError) return <p className="text-sm text-destructive">Não foi possível carregar as configurações.</p>;
  if (!estado) return null;
  return mostraPainel ? <VisaoDoPainel habilitado /> : <KanbanDaConfiguracao estado={estado} />;
}

export default function ConfiguracoesVisaoGeral() {
  const { estado, isLoading, isError } = useConfiguracaoMinima();
  const [verItens, setVerItens] = useState(false);
  const contaPronta = !!estado?.contaPronta;
  const alternar = contaPronta ? (
    <AlternarVisao estado={estado!} verItens={verItens} onAlternar={() => setVerItens((v) => !v)} />
  ) : undefined;

  return (
    <AppLayout title="Visão geral" actions={alternar}>
      <ConteudoDaVisaoGeral estado={estado} isLoading={isLoading} isError={isError} mostraPainel={contaPronta && !verItens} />
    </AppLayout>
  );
}
