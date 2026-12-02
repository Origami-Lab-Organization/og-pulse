import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { TransferirSuperAdminDialog } from '@/components/configuracoes/TransferirSuperAdminDialog';
import { LinhaDoCartao } from '@/components/configuracoes/painel/BlocosDoPainel';
import { useContaDoSuperAdmin } from '@/hooks/usePainelDaConta';
import { useEmpresa } from '@/hooks/useEmpresa';
import { rotuloDoFuso } from '@/lib/configuracoes/empresa';
import { dataCompleta } from '@/lib/configuracoes/painelDaConta';
import { formatCNPJ } from '@/lib/masks';
import {
  PlanoDaConta,
  type ContaDoSuperAdminProps,
  type CorpoDoPlanoProps,
  type DadoDoCartaoProps,
  type PrimeiraLinhaProps,
} from '@/types/painelDaConta';

/**
 * Primeira linha do painel (US-0068, cenário 3): plano, quem administra e empresa. Só o super-admin
 * a vê; o banco também recusa a RPC a qualquer outro.
 */

function Dado(props: Readonly<DadoDoCartaoProps>) {
  const { rotulo, valor, mono } = props;
  return (
    <div className="flex justify-between gap-3 border-t px-4 py-2.5 text-sm first:border-t-0">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className={mono ? 'font-mono tabular-nums' : 'text-right'}>{valor || '—'}</span>
    </div>
  );
}

function CorpoDoPlano(props: Readonly<CorpoDoPlanoProps>) {
  const { conta } = props;
  const emTeste = conta.plano === PlanoDaConta.TESTE;
  const fim = conta.fim_do_teste && dataCompleta(conta.fim_do_teste);
  const desde = conta.plano_desde && dataCompleta(conta.plano_desde);
  return (
    <>
      <p className="flex items-baseline gap-2 px-4 py-4">
        <span className="font-mono text-2xl font-semibold tabular-nums">{conta.pessoas_ativas}</span>
        <span className="text-muted-foreground">{conta.pessoas_ativas === 1 ? 'pessoa ativa' : 'pessoas ativas'}</span>
      </p>
      <div className="border-t">
        <Dado rotulo={emTeste ? 'Fim do teste' : 'Ativo desde'} valor={emTeste ? fim : desde} mono />
      </div>
    </>
  );
}

function CartaoDoPlano(props: Readonly<ContaDoSuperAdminProps>) {
  const { conta, carregando } = props;
  const selo = conta?.plano === PlanoDaConta.TESTE ? <Badge variant="warning">Em teste</Badge> : <Badge variant="success">Ativo</Badge>;
  return (
    <CartaoDeConfiguracao titulo="Plano da conta" extra={conta && selo} semRecuo comAcoesDaPagina className="flex-[1_1_300px]">
      {carregando || !conta ? <Skeleton className="m-4 h-16" /> : <CorpoDoPlano conta={conta} />}
    </CartaoDeConfiguracao>
  );
}

function CartaoDeQuemAdministra(props: Readonly<ContaDoSuperAdminProps>) {
  const { conta, carregando } = props;
  const [transferindo, setTransferindo] = useState(false);
  return (
    <CartaoDeConfiguracao titulo="Quem administra" semRecuo className="flex-[1_1_300px]">
      {carregando && <Skeleton className="m-4 h-16" />}
      {conta?.administradores.map((a) => (
        <LinhaDoCartao
          key={a.user_id}
          acao={<Badge variant="neutral">{a.super_admin ? 'Super-admin' : a.perfil ?? 'Admin'}</Badge>}
        >
          <strong className="font-semibold">{a.nome}</strong>
        </LinhaDoCartao>
      ))}
      <div className="border-t px-4 py-2.5">
        <Button variant="outline" size="sm" onClick={() => setTransferindo(true)}>
          Transferir super-admin
        </Button>
      </div>
      <TransferirSuperAdminDialog open={transferindo} onOpenChange={setTransferindo} />
    </CartaoDeConfiguracao>
  );
}

function CartaoDaEmpresa() {
  const { data: empresa, isLoading } = useEmpresa();
  const editar = (
    <Button asChild variant="outline" size="sm">
      <Link to="/configuracoes/empresa">Editar</Link>
    </Button>
  );
  return (
    <CartaoDeConfiguracao titulo="Empresa" extra={editar} semRecuo className="flex-[1_1_300px]">
      {isLoading || !empresa ? (
        <Skeleton className="m-4 h-24" />
      ) : (
        <>
          <Dado rotulo="Razão social" valor={empresa.razao_social} />
          <Dado rotulo="CNPJ" valor={empresa.cnpj && formatCNPJ(empresa.cnpj)} mono />
          <Dado rotulo="Fuso" valor={rotuloDoFuso(empresa.fuso_horario)} />
        </>
      )}
    </CartaoDeConfiguracao>
  );
}

export function PrimeiraLinhaDoSuperAdmin(props: Readonly<PrimeiraLinhaProps>) {
  const { data: conta, isLoading, souSuperAdmin } = useContaDoSuperAdmin(props.habilitado);
  if (!souSuperAdmin) return null;
  return (
    <div className="flex flex-wrap items-stretch gap-4">
      <CartaoDoPlano conta={conta} carregando={isLoading} />
      <CartaoDeQuemAdministra conta={conta} carregando={isLoading} />
      <CartaoDaEmpresa />
    </div>
  );
}
