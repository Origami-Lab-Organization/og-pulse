import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { Check, Footprints, KeyRound, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { TransferirSuperAdminDialog } from '@/components/configuracoes/TransferirSuperAdminDialog';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboardingModal } from '@/components/onboarding/OnboardingProvider';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { useProfileNameForUser } from '@/hooks/useAccessProfiles';
import { personInitials } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { AtalhoDaContaProps, CartaoDaPessoaProps, DadoDaPessoa, OpcaoDeTemaProps } from '@/types/configuracaoUi';

/**
 * Minha conta (US-0065): o que é da pessoa, não da empresa. Todo mundo logado chega aqui.
 *
 * Só dados que a sessão já tem da própria pessoa (nome, e-mail, cargo, jornada, perfil, último
 * acesso), cada um só quando existe; nada de remuneração ou custo. Nome e e-mail vêm do cadastro e
 * não se editam aqui, por isso são texto, e não campo (crítica de design de 30/11/2026).
 */

const TEMA_CLARO = 'light';
const TEMA_ESCURO = 'dark';

function formatarUltimoAcesso(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const data = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${data} às ${hora}`;
}

function OpcaoDeTema(props: OpcaoDeTemaProps) {
  const { rotulo, icone: Icone, selecionado, onEscolher } = props;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selecionado}
      onClick={onEscolher}
      className={cn(
        'relative flex flex-1 flex-col items-center gap-2 rounded-lg border bg-card px-4 py-5 text-sm transition-colors',
        'hover:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selecionado && 'border-primary bg-accent-subtle font-medium',
      )}
    >
      <Icone aria-hidden className={cn('h-6 w-6', selecionado ? 'text-primary' : 'text-muted-foreground')} />
      {rotulo}
      {selecionado && <Check aria-hidden className="absolute right-2 top-2 h-4 w-4 text-primary" />}
    </button>
  );
}

function AtalhoDaConta(props: AtalhoDaContaProps) {
  const { icone: Icone, rotulo, acao, onClick } = props;
  return (
    <div className="flex min-h-[56px] items-center gap-3 border-t px-4 py-2 text-sm first:border-t-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icone aria-hidden className="h-4 w-4" />
      </span>
      <span className="flex-1">{rotulo}</span>
      <Button variant="outline" size="sm" onClick={onClick}>
        {acao}
      </Button>
    </div>
  );
}

function CartaoDaPessoa(props: CartaoDaPessoaProps) {
  const { nome, cargo, foto, superAdmin, dados } = props;
  return (
    <Card className="flex flex-wrap items-center gap-x-8 gap-y-5 p-5">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar className="h-16 w-16">
          <AvatarImage src={foto} alt="" className="object-cover" />
          <AvatarFallback className="bg-primary text-lg font-medium text-primary-foreground">
            {personInitials(nome)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2 text-lg font-semibold">
            <span className="truncate">{nome}</span>
            {superAdmin && (
              <span className="shrink-0 rounded-full bg-accent-subtle px-2 py-0.5 text-xs font-medium text-primary">
                Super-admin
              </span>
            )}
          </p>
          {cargo && <p className="truncate text-sm text-muted-foreground">{cargo}</p>}
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 border-l pl-8 text-sm max-md:border-l-0 max-md:pl-0 md:grid-cols-4">
        {dados.map((d) => (
          <div key={d.rotulo} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{d.rotulo}</dt>
            <dd className="truncate font-medium" title={d.valor}>
              {d.valor}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default function MinhaConta() {
  const { employee, user, can } = useAuth();
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { openOnboarding } = useOnboardingModal();
  const { byId } = useEmployeeDirectoryMap(Boolean(employee?.id));
  const { data: perfil } = useProfileNameForUser(user?.id);
  const { souSuperAdmin } = useSuperAdmin();
  const [transferindo, setTransferindo] = useState(false);

  if (!employee) return null;
  const foto = byId.get(employee.id)?.foto_url || undefined;
  const escuro = resolvedTheme === TEMA_ESCURO;

  const dados = [
    { rotulo: 'E-mail', valor: employee.email },
    { rotulo: 'Perfil de acesso', valor: perfil ?? null },
    { rotulo: 'Jornada', valor: employee.jornada_diaria ? `${employee.jornada_diaria} h por dia` : null },
    { rotulo: 'Último acesso', valor: formatarUltimoAcesso(user?.last_sign_in_at) },
  ].filter((d): d is DadoDaPessoa => !!d.valor);

  return (
    <AppLayout title="Minha conta">
      <div className="grid max-w-5xl gap-4">
        <CartaoDaPessoa
          nome={employee.nome}
          cargo={employee.cargo}
          foto={foto}
          superAdmin={souSuperAdmin}
          dados={dados}
        />

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CartaoDeConfiguracao titulo="Aparência">
            <div role="radiogroup" aria-label="Tema" className="flex gap-3">
              <OpcaoDeTema rotulo="Claro" icone={Sun} selecionado={!escuro} onEscolher={() => setTheme(TEMA_CLARO)} />
              <OpcaoDeTema rotulo="Escuro" icone={Moon} selecionado={escuro} onEscolher={() => setTheme(TEMA_ESCURO)} />
            </div>
          </CartaoDeConfiguracao>

          <CartaoDeConfiguracao titulo="Conta e ajuda" semRecuo>
            <AtalhoDaConta icone={KeyRound} rotulo="Senha" acao="Alterar" onClick={() => navigate('/change-password')} />
            {souSuperAdmin && (
              <AtalhoDaConta icone={ShieldCheck} rotulo="Super-admin" acao="Transferir" onClick={() => setTransferindo(true)} />
            )}
            <AtalhoDaConta icone={Sparkles} rotulo="Tour do Pulse" acao="Refazer" onClick={() => openOnboarding()} />
            {can('configuracao:editar') && (
              <AtalhoDaConta icone={Footprints} rotulo="Primeiros passos" acao="Abrir" onClick={() => navigate('/ajuda')} />
            )}
          </CartaoDeConfiguracao>
        </div>
      </div>
      {souSuperAdmin && <TransferirSuperAdminDialog open={transferindo} onOpenChange={setTransferindo} />}
    </AppLayout>
  );
}
