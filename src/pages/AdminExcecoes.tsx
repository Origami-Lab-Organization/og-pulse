/**
 * Uma tela por parâmetro da empresa (antes eram nove abas dentro do "Portal do Admin").
 *
 * O cabeçalho do título e da descrição vive aqui, no `AppLayout`, como em toda página do
 * sistema — por isso o componente de dentro não repete o próprio nome. Ver `sidebar-nav.ts`.
 */
import { AppLayout } from '@/components/layout/AppLayout';
import { CapabilityOverridesSettings } from '@/components/settings/CapabilityOverridesSettings';

export default function AdminExcecoes() {
  return (
    <AppLayout
      title="Exceções de acesso"
    >
      <CapabilityOverridesSettings />
    </AppLayout>
  );
}
