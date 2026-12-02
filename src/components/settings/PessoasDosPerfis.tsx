import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { FiltrosDasPessoas, TabelaDePessoas } from './TabelaDePessoas';
import { useAuth } from '@/contexts/AuthContext';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import {
  useAssignRoles,
  useCapabilities,
  useCapabilityOverrides,
  usePeopleWithRole,
  useTenantRoles,
} from '@/hooks/useAccessProfiles';
import {
  atribuicoesASalvar,
  escolherPerfil,
  excecoesPorPessoa,
  filtrarPessoas,
  manterSoAsRecusadas,
} from '@/lib/configuracoes/pessoasDosPerfis';
import { hojeEmBrasilia } from '@/lib/configuracoes/horarioDeBrasilia';
import { PROFILE_ADMIN_CAPABILITY, SituacaoDasPessoas, type PersonWithRole } from '@/types/accessProfile';
import type { PessoasDosPerfisProps } from '@/types/configuracaoTelas';

/**
 * Aba Pessoas de Perfis de acesso (US-0075): quem tem cada perfil e a troca, linha a linha, com
 * Salvar e Descartar na barra do topo. Cada troca é gravada à parte; a recusada continua marcada
 * na tela com o motivo, e as outras gravam (o padrão do Custo da Hora).
 *
 * Exceções são lidas só para o selo da linha; quem as edita é a tela de Exceções.
 *
 * Ver a aba segue a rota (`configuracao:editar`); trocar exige `pessoa:editar-papel`, a mesma
 * capacidade que a policy de `user_tenant_roles` cobra. Sem ela, os seletores ficam desativados.
 */
export function PessoasDosPerfis(props: PessoasDosPerfisProps) {
  const { perfilFiltrado, onFiltrar, alteracoes, onAlteracoes } = props;
  const pessoasQuery = usePeopleWithRole();
  const rolesQuery = useTenantRoles();
  const { data: capabilities = [] } = useCapabilities();
  const { data: overrides = [] } = useCapabilityOverrides();
  const { user, can } = useAuth();
  const { superAdminId } = useSuperAdmin();
  const assignRoles = useAssignRoles();
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState(SituacaoDasPessoas.ATIVAS);
  const [erros, setErros] = useState<Record<string, string>>({});

  const pessoas = useMemo(() => pessoasQuery.data ?? [], [pessoasQuery.data]);
  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const contexto = useMemo(() => ({ usuarioAtual: user?.id ?? null, superAdminId }), [user?.id, superAdminId]);
  // Filtro de URL velha (perfil apagado) vale como "todos", em vez de uma lista vazia sem motivo.
  const filtro = roles.some((r) => r.id === perfilFiltrado) ? perfilFiltrado : null;
  const visiveis = useMemo(() => filtrarPessoas(pessoas, busca, filtro, situacao), [pessoas, busca, filtro, situacao]);
  const selos = useMemo(
    () => excecoesPorPessoa(overrides, new Map(capabilities.map((c) => [c.key, c.label])), hojeEmBrasilia()),
    [overrides, capabilities],
  );
  const aSalvar = atribuicoesASalvar(alteracoes, pessoas, contexto);

  const salvar = async () => {
    const resultado = await assignRoles.mutateAsync(aSalvar);
    onAlteracoes((atual) => manterSoAsRecusadas(atual, resultado.falhas.map((f) => f.userId)));
    setErros(Object.fromEntries(resultado.falhas.map((f) => [f.userId, f.mensagem])));
  };

  const escolher = (pessoa: PersonWithRole, roleId: string) => {
    onAlteracoes((atual) => escolherPerfil(atual, pessoa, roleId));
    setErros(({ [pessoa.userId]: _resolvido, ...resto }) => resto);
  };

  const descartar = () => {
    onAlteracoes({});
    setErros({});
  };

  const recarregar = () => {
    void pessoasQuery.refetch();
    void rolesQuery.refetch();
  };

  return (
    <>
      <BarraDeSalvar sujo={aSalvar.length > 0} salvando={assignRoles.isPending} onSalvar={() => void salvar()} onDescartar={descartar} />
      <CartaoDeConfiguracao
        titulo="Pessoas"
        semRecuo
        extra={
          <FiltrosDasPessoas
            busca={busca}
            onBuscar={setBusca}
            perfilFiltrado={filtro}
            onFiltrar={onFiltrar}
            situacao={situacao}
            onSituacao={setSituacao}
            roles={roles}
          />
        }
      >
        {pessoasQuery.isLoading || rolesQuery.isLoading ? (
          <CarregandoPessoas />
        ) : pessoasQuery.isError || rolesQuery.isError ? (
          <ErroAoCarregar onRetry={recarregar} />
        ) : (
          <TabelaDePessoas
            pessoas={visiveis}
            roles={roles}
            alteracoes={alteracoes}
            contexto={contexto}
            excecoes={selos}
            erros={erros}
            somenteLeitura={assignRoles.isPending || !can(PROFILE_ADMIN_CAPABILITY)}
            onEscolher={escolher}
          />
        )}
      </CartaoDeConfiguracao>
    </>
  );
}

function CarregandoPessoas() {
  return (
    <div className="space-y-2 p-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

function ErroAoCarregar({ onRetry }: { onRetry: () => void }) {
  // harness-ok: componente interno de estado de erro.
  return (
    <div role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-destructive">
      <p>Não foi possível carregar as pessoas.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="h-4 w-4" />
        Tentar de novo
      </Button>
    </div>
  );
}
