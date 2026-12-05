import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { Detalhe, LinhaDoCartao, NadaPendente } from '@/components/configuracoes/painel/BlocosDoPainel';
import { useAuth } from '@/contexts/AuthContext';
import { useUltimasAlteracoes } from '@/hooks/usePainelDaConta';
import {
  ROTULO_DA_SITUACAO,
  ROTULO_DO_AVISO,
  haQuantosDias,
  linhasDeIntegracao,
  linhasDePendencia,
  quandoFoi,
} from '@/lib/configuracoes/painelDaConta';
import { cn } from '@/lib/utils';
import {
  SituacaoDaIntegracao,
  type AvisoNoPainel,
  type CartaoDeAlteracoesProps,
  type CartaoDeAvisosProps,
  type CartaoDeIntegracoesProps,
  type CartaoDePendenciasProps,
  type UltimoEnvioProps,
} from '@/types/painelDaConta';

/** Pendências, integrações, avisos automáticos e últimas alterações (US-0068). */

const VARIANTE_DA_SITUACAO = {
  [SituacaoDaIntegracao.CONECTADA]: 'success',
  [SituacaoDaIntegracao.COM_ERRO]: 'destructive',
  [SituacaoDaIntegracao.RECONECTAR]: 'warning',
  [SituacaoDaIntegracao.DESLIGADA]: 'neutral',
} as const;

export function CartaoDePendencias(props: Readonly<CartaoDePendenciasProps>) {
  const { pendencias, hoje } = props;
  const { can } = useAuth();
  const linhas = linhasDePendencia(pendencias, hoje);
  const contador = linhas.length > 0 && <Badge variant="warning">{linhas.length}</Badge>;
  return (
    <CartaoDeConfiguracao titulo="Pendências do mês" extra={contador} semRecuo comAcoesDaPagina className="flex-[999_1_520px]">
      {linhas.length === 0 && <NadaPendente />}
      {linhas.map((l) => (
        <LinhaDoCartao
          key={l.chave}
          acao={
            can(l.capacidade) && (
              <Button asChild variant="outline" size="sm">
                <Link to={l.url}>{l.acao}</Link>
              </Button>
            )
          }
        >
          {l.titulo}
          {l.detalhe && <Detalhe>{l.detalhe}</Detalhe>}
        </LinhaDoCartao>
      ))}
    </CartaoDeConfiguracao>
  );
}

export function CartaoDeIntegracoes(props: Readonly<CartaoDeIntegracoesProps>) {
  const { integracoes, hoje } = props;
  const { can } = useAuth();
  const atalho = can('integracoes:gerir') && (
    <Button asChild variant="outline" size="sm">
      <Link to="/configuracoes/integracoes">Integrações</Link>
    </Button>
  );
  return (
    <CartaoDeConfiguracao titulo="Integrações" extra={atalho} semRecuo className="flex-[1_1_420px]">
      {linhasDeIntegracao(integracoes, hoje).map((l) => (
        <LinhaDoCartao key={l.nome} acao={<Badge variant={VARIANTE_DA_SITUACAO[l.situacao]}>{ROTULO_DA_SITUACAO[l.situacao]}</Badge>}>
          <strong className="font-semibold">{l.nome}</strong>
          {l.detalhe && <Detalhe>{l.detalhe}</Detalhe>}
        </LinhaDoCartao>
      ))}
    </CartaoDeConfiguracao>
  );
}

function UltimoEnvio(props: Readonly<UltimoEnvioProps>) {
  const { aviso, hoje } = props;
  if (!aviso.ligado) return <Badge variant="neutral">Desligado</Badge>;
  if (aviso.parado) {
    return <Badge variant="warning">{aviso.ultimo_envio ? haQuantosDias(aviso.ultimo_envio, hoje) : 'Nunca'}</Badge>;
  }
  if (!aviso.ultimo_envio) return <span className="text-muted-foreground">—</span>;
  return <span className="font-mono text-sm tabular-nums">{quandoFoi(aviso.ultimo_envio, hoje)}</span>;
}

function LinhaDoAviso(props: Readonly<UltimoEnvioProps>) {
  const { aviso, hoje } = props;
  const apagado = !aviso.ligado && 'text-muted-foreground';
  return (
    <TableRow>
      <TableCell className={cn(apagado)}>{ROTULO_DO_AVISO[aviso.aviso]}</TableCell>
      <TableCell>
        <UltimoEnvio aviso={aviso} hoje={hoje} />
      </TableCell>
      <TableCell className={cn('text-right font-mono tabular-nums', apagado)}>{aviso.ligado ? aviso.na_semana : '—'}</TableCell>
    </TableRow>
  );
}

export function CartaoDeAvisos(props: Readonly<CartaoDeAvisosProps>) {
  const { avisos, hoje } = props;
  const atalho = (
    <Button asChild variant="outline" size="sm">
      <Link to="/configuracoes/alertas?aba=avisos">Alertas</Link>
    </Button>
  );
  return (
    <CartaoDeConfiguracao titulo="Avisos automáticos" extra={atalho} semRecuo className="flex-[1_1_420px]">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Aviso</TableHead>
            <TableHead className="w-36">Último envio</TableHead>
            <TableHead className="w-24 text-right">Na semana</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {avisos.map((a: AvisoNoPainel) => (
            <LinhaDoAviso key={a.aviso} aviso={a} hoje={hoje} />
          ))}
        </TableBody>
      </Table>
    </CartaoDeConfiguracao>
  );
}

export function CartaoDeAlteracoes(props: Readonly<CartaoDeAlteracoesProps>) {
  const { hoje } = props;
  const { data: alteracoes = [], isLoading } = useUltimasAlteracoes();
  return (
    <CartaoDeConfiguracao titulo="Últimas alterações" semRecuo>
      {isLoading && <Skeleton className="m-4 h-16" />}
      {!isLoading && alteracoes.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhuma alteração</p>}
      {alteracoes.map((a) => (
        <LinhaDoCartao
          key={a.id}
          acao={
            <span className="text-xs text-muted-foreground">
              {a.autorNome ?? '—'} · {quandoFoi(a.quando, hoje)}
            </span>
          }
        >
          {a.area} · {a.resumo}
          {a.permissao && (
            <Badge variant="destructive" className="ml-2">
              Permissão
            </Badge>
          )}
        </LinhaDoCartao>
      ))}
    </CartaoDeConfiguracao>
  );
}
