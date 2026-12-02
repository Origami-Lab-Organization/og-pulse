import { PrimeiraLinhaDoSuperAdmin } from '@/components/configuracoes/painel/PrimeiraLinhaDoSuperAdmin';
import { CartaoDeAcesso, CartaoDeAdocao, CartaoDePerfis } from '@/components/configuracoes/painel/CartoesDeAcesso';
import {
  CartaoDeAlteracoes,
  CartaoDeAvisos,
  CartaoDeIntegracoes,
  CartaoDePendencias,
} from '@/components/configuracoes/painel/CartoesDaRotina';
import type { PainelDaContaProps } from '@/types/painelDaConta';

/**
 * Painel da conta (US-0068), na disposição do desenho aprovado: a linha da conta (só o
 * super-admin), pendências e adoção, perfis e acesso, integrações e avisos, e as últimas alterações.
 */
export function PainelDaConta(props: Readonly<PainelDaContaProps>) {
  const { painel } = props;
  return (
    <div className="flex flex-col gap-4">
      <PrimeiraLinhaDoSuperAdmin habilitado />
      <div className="flex flex-wrap items-stretch gap-4">
        <CartaoDePendencias pendencias={painel.pendencias} hoje={painel.hoje} />
        <CartaoDeAdocao adocao={painel.adocao} />
      </div>
      <div className="flex flex-wrap items-stretch gap-4">
        <CartaoDePerfis perfis={painel.perfis} />
        <CartaoDeAcesso acesso={painel.acesso} hoje={painel.hoje} />
      </div>
      <div className="flex flex-wrap items-stretch gap-4">
        <CartaoDeIntegracoes integracoes={painel.integracoes} hoje={painel.hoje} />
        <CartaoDeAvisos avisos={painel.avisos} hoje={painel.hoje} />
      </div>
      <CartaoDeAlteracoes hoje={painel.hoje} />
    </div>
  );
}
