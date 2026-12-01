import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, CircleAlert, CircleCheck, Footprints, KeyRound, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { TransferirSuperAdminDialog } from '@/components/configuracoes/TransferirSuperAdminDialog';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { useMeuCadastroNoTime } from '@/hooks/useEmpresa';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboardingModal } from '@/components/onboarding/OnboardingProvider';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { useProfileNameForUser } from '@/hooks/useAccessProfiles';
import { faltasNoCadastro } from '@/lib/configuracoes/empresa';
import { personInitials } from '@/lib/formatters';
import type { CartaoDaPessoaProps, LinhaDeAcaoProps, LinhaDeDadoProps } from '@/types/configuracaoUi';
import type { StatusDoCadastroProps } from '@/types/empresa';

/**
 * Minha conta (US-0065, refeita na US-0066): quem é a pessoa no topo e, embaixo, duas colunas
 * iguais — o que a conta é ("Dados da conta") e o que dá para fazer ("Ações"). Só dados da própria
 * pessoa, cada um só quando existe; nada de remuneração ou custo. O tema fica no menu do nome.
 */

function formatarUltimoAcesso(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const data = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${data} às ${hora}`;
}

function CartaoDaPessoa(props: CartaoDaPessoaProps) {
  const { nome, cargo, foto, superAdmin } = props;
  return (
    <Card className="flex min-w-0 items-center gap-5 p-6">
      <Avatar className="h-16 w-16">
        <AvatarImage src={foto} alt="" className="object-cover" />
        <AvatarFallback className="bg-primary text-xl font-semibold text-primary-foreground">{personInitials(nome)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2.5 text-xl font-semibold">
          <span className="truncate">{nome}</span>
          {superAdmin && (
            <span className="shrink-0 rounded-full bg-accent-subtle px-2.5 py-0.5 text-xs font-semibold text-primary">Super-admin</span>
          )}
        </p>
        {cargo && <p className="mt-1 truncate text-sm text-muted-foreground">{cargo}</p>}
      </div>
    </Card>
  );
}

function LinhaDeDado(props: LinhaDeDadoProps) {
  const { rotulo, children } = props;
  return (
    <div className="flex min-h-[56px] items-center gap-3 border-t px-5 py-2 text-sm first:border-t-0">
      <dt className="flex-1 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function LinhaDeAcao(props: LinhaDeAcaoProps) {
  const { icone: Icone, rotulo, onClick } = props;
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[56px] w-full items-center gap-3 border-t px-5 py-2 text-left text-sm transition-colors first:border-t-0 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icone aria-hidden className="h-4 w-4" />
      </span>
      <span className="flex-1 font-medium">{rotulo}</span>
      <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
    </button>
  );
}

function StatusDoCadastro({ cadastro }: StatusDoCadastroProps) {
  const faltas = faltasNoCadastro(cadastro);
  const completo = faltas.length === 0;
  const Icone = completo ? CircleCheck : CircleAlert;
  return (
    <span className={completo ? 'inline-flex items-center gap-1.5 text-success-emphasis' : 'inline-flex items-center gap-1.5 text-warning-emphasis'}>
      <Icone aria-hidden className="h-4 w-4 shrink-0" />
      {completo ? 'Completo' : `Falta ${faltas.join(', ')}`}
    </span>
  );
}

export default function MinhaConta() {
  const { employee, user, can } = useAuth();
  const navigate = useNavigate();
  const { openOnboarding } = useOnboardingModal();
  const { byId } = useEmployeeDirectoryMap(Boolean(employee?.id));
  const { data: perfil } = useProfileNameForUser(user?.id);
  const { souSuperAdmin } = useSuperAdmin();
  const configura = can('configuracao:editar');
  const { data: cadastro } = useMeuCadastroNoTime(configura);
  const [transferindo, setTransferindo] = useState(false);

  if (!employee) return null;
  const foto = byId.get(employee.id)?.foto_url || undefined;
  const ultimoAcesso = formatarUltimoAcesso(user?.last_sign_in_at);
  const fichaId = cadastro?.employeeId ?? employee.id;

  return (
    <AppLayout title="Minha conta">
      <div className="grid max-w-5xl gap-4">
        <CartaoDaPessoa nome={employee.nome} cargo={employee.cargo} foto={foto} superAdmin={souSuperAdmin} />

        <div className="grid items-stretch gap-4 lg:grid-cols-2">
          <CartaoDeConfiguracao titulo="Dados da conta" semRecuo>
            <dl>
              {employee.email && <LinhaDeDado rotulo="E-mail">{employee.email}</LinhaDeDado>}
              {perfil && <LinhaDeDado rotulo="Perfil de acesso">{perfil}</LinhaDeDado>}
              {employee.jornada_diaria ? <LinhaDeDado rotulo="Jornada">{`${employee.jornada_diaria} h por dia`}</LinhaDeDado> : null}
              {ultimoAcesso && (
                <LinhaDeDado rotulo="Último acesso">
                  <span className="font-mono text-[13px]">{ultimoAcesso}</span>
                </LinhaDeDado>
              )}
              {cadastro && (
                <LinhaDeDado rotulo="Cadastro no time">
                  <StatusDoCadastro cadastro={cadastro} />
                </LinhaDeDado>
              )}
            </dl>
          </CartaoDeConfiguracao>

          <CartaoDeConfiguracao titulo="Ações" semRecuo>
            {can('pessoa:ler-ficha-completa') && (
              <LinhaDeAcao icone={UserRound} rotulo="Abrir minha ficha" onClick={() => navigate(`/employees/${fichaId}`)} />
            )}
            <LinhaDeAcao icone={KeyRound} rotulo="Alterar senha" onClick={() => navigate('/change-password')} />
            {souSuperAdmin && <LinhaDeAcao icone={ShieldCheck} rotulo="Transferir super-admin" onClick={() => setTransferindo(true)} />}
            <LinhaDeAcao icone={Sparkles} rotulo="Refazer o tour" onClick={() => openOnboarding()} />
            {configura && <LinhaDeAcao icone={Footprints} rotulo="Primeiros passos" onClick={() => navigate('/ajuda')} />}
          </CartaoDeConfiguracao>
        </div>
      </div>
      {souSuperAdmin && <TransferirSuperAdminDialog open={transferindo} onOpenChange={setTransferindo} />}
    </AppLayout>
  );
}
