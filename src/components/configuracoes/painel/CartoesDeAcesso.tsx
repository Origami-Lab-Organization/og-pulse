import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { Detalhe, LinhaDoCartao, Medidor, NadaPendente } from '@/components/configuracoes/painel/BlocosDoPainel';
import { useAuth } from '@/contexts/AuthContext';
import { useDesativarAcesso, useReenviarConvite } from '@/hooks/usePainelDaConta';
import { dataCurta, haQuantosDias, resumoDasAreasSensiveis } from '@/lib/configuracoes/painelDaConta';
import type {
  BotaoDaFichaProps,
  CartaoDeAcessoProps,
  CartaoDeAdocaoProps,
  CartaoDePerfisProps,
  DesativarAcessoDialogProps,
  PessoaSemAcesso,
  SeloSensivelProps,
} from '@/types/painelDaConta';

/** Adoção, pessoas por perfil e acesso (US-0068). */

const MAX_LINHAS_DE_ACESSO = 8;

export function CartaoDeAdocao(props: Readonly<CartaoDeAdocaoProps>) {
  const { adocao } = props;
  return (
    <CartaoDeConfiguracao titulo="Entraram nos últimos 7 dias" className="flex-[1_1_260px]">
      <div className="py-2">
        <Medidor valor={adocao.entraram} total={adocao.ativos} rotulo={`de ${adocao.ativos} pessoas ativas`} />
      </div>
    </CartaoDeConfiguracao>
  );
}

function SeloSensivel(props: Readonly<SeloSensivelProps>) {
  if (!props.texto) return <span className="text-muted-foreground">—</span>;
  return <Badge variant="destructive">{props.texto}</Badge>;
}

export function CartaoDePerfis(props: Readonly<CartaoDePerfisProps>) {
  const { perfis } = props;
  const { excecoes } = perfis;
  const atalho = (
    <Button asChild variant="outline" size="sm">
      <Link to="/configuracoes/perfis">Perfis de acesso</Link>
    </Button>
  );
  const excecoesSensiveis = excecoes.sensiveis ? `${excecoes.sensiveis} com dado sensível` : null;
  return (
    <CartaoDeConfiguracao titulo="Pessoas por perfil" extra={atalho} semRecuo className="flex-[1_1_420px]">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Perfil</TableHead>
            <TableHead className="w-20 text-right">Pessoas</TableHead>
            <TableHead className="w-48">Vê dado sensível</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {perfis.perfis.map((p) => (
            <TableRow key={p.perfil}>
              <TableCell>{p.perfil}</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{p.pessoas}</TableCell>
              <TableCell>
                <SeloSensivel texto={resumoDasAreasSensiveis(p.sensiveis)} />
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell>Exceções ativas</TableCell>
            <TableCell className="text-right font-mono tabular-nums">{excecoes.ativas}</TableCell>
            <TableCell>
              <SeloSensivel texto={excecoesSensiveis} />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </CartaoDeConfiguracao>
  );
}

function DesativarAcessoDialog(props: Readonly<DesativarAcessoDialogProps>) {
  const { pessoa, onOpenChange } = props;
  const desativar = useDesativarAcesso();
  return (
    <AlertDialog open={!!pessoa} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desativar o acesso de {pessoa?.nome}?</AlertDialogTitle>
          <AlertDialogDescription className="sr-only">Confirme para bloquear o acesso</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={desativar.isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={desativar.isPending}
            onClick={(e) => {
              e.preventDefault();
              if (pessoa) desativar.mutate(pessoa.employee_id, { onSuccess: () => onOpenChange(false) });
            }}
          >
            {desativar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Desativar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BotaoDaFicha(props: Readonly<BotaoDaFichaProps>) {
  if (!props.pode) return null;
  return (
    <Button asChild variant="outline" size="sm" className="border-destructive/40 text-destructive hover:text-destructive">
      <Link to={`/employees/${props.employeeId}`}>Bloquear acesso</Link>
    </Button>
  );
}

function ultimoAcesso(p: PessoaSemAcesso, hoje: string): string {
  return p.ultimo_acesso ? haQuantosDias(p.ultimo_acesso, hoje) : 'nunca entrou';
}

/**
 * Desligado com login ativo leva à ficha: o bloqueio que existe troca o status para "bloqueado" e
 * apagaria o "desligado". Sem acesso há 30 dias usa esse bloqueio; convite usa o reenvio.
 */
export function CartaoDeAcesso(props: Readonly<CartaoDeAcessoProps>) {
  const { acesso, hoje } = props;
  const { can } = useAuth();
  const reenviar = useReenviarConvite();
  const [desativando, setDesativando] = useState<PessoaSemAcesso | null>(null);
  const podeEditar = can('pessoa:editar');
  const podeVerFicha = can('pessoa:ler-ficha-completa');
  const total = acesso.desligados.length + acesso.sem_acesso.length + acesso.convites.length;

  const linhas = [
    ...acesso.desligados.map((p) => (
      <LinhaDoCartao key={`d-${p.employee_id}`} acao={<BotaoDaFicha employeeId={p.employee_id} pode={podeVerFicha} />}>
        <strong className="font-semibold">{p.nome}</strong> {p.desde ? `desligado em ${dataCurta(p.desde)}` : 'desligado'}
        <Detalhe>login ativo</Detalhe>
      </LinhaDoCartao>
    )),
    ...acesso.sem_acesso.map((p) => (
      <LinhaDoCartao
        key={`s-${p.employee_id}`}
        acao={podeEditar && <Button variant="outline" size="sm" onClick={() => setDesativando(p)}>Desativar</Button>}
      >
        <strong className="font-semibold">{p.nome}</strong> sem acesso
        <Detalhe>{ultimoAcesso(p, hoje)}</Detalhe>
      </LinhaDoCartao>
    )),
    ...acesso.convites.map((p) => (
      <LinhaDoCartao
        key={`c-${p.employee_id}`}
        acao={
          podeEditar && (
            <Button
              variant="outline"
              size="sm"
              disabled={reenviar.isPending && reenviar.variables === p.employee_id}
              onClick={() => reenviar.mutate(p.employee_id)}
            >
              Reenviar convite
            </Button>
          )
        }
      >
        <strong className="font-semibold">{p.nome}</strong> não aceitou o convite
        <Detalhe>{haQuantosDias(p.convidado_em, hoje)}</Detalhe>
      </LinhaDoCartao>
    )),
  ];

  const contador = total > 0 && <Badge variant="warning">{total}</Badge>;
  return (
    <CartaoDeConfiguracao titulo="Acesso" extra={contador} semRecuo className="flex-[1_1_420px]">
      {total === 0 && <NadaPendente />}
      {linhas.slice(0, MAX_LINHAS_DE_ACESSO)}
      {total > MAX_LINHAS_DE_ACESSO && (
        <LinhaDoCartao
          acao={
            podeVerFicha && (
              <Button asChild variant="outline" size="sm">
                <Link to="/employees">Pessoas</Link>
              </Button>
            )
          }
        >
          <span className="text-muted-foreground">e mais {total - MAX_LINHAS_DE_ACESSO}</span>
        </LinhaDoCartao>
      )}
      <DesativarAcessoDialog pessoa={desativando} onOpenChange={(aberto) => !aberto && setDesativando(null)} />
    </CartaoDeConfiguracao>
  );
}
