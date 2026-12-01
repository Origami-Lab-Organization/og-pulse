import { AppLayout } from '@/components/layout/AppLayout';
import { ContaAzulCard } from '@/components/integrations/ContaAzulCard';
import { ContaAzulCostCentersCard } from '@/components/integrations/ContaAzulCostCentersCard';
import { OneDriveDoComercialCard } from '@/components/integrations/OneDriveDoComercialCard';

export default function AdminIntegracoes() {
  return (
    <AppLayout
      title="Integrações"
      description="Sistemas externos ligados à empresa. Cada empresa conecta a própria conta, e o Pulse nunca vê nem guarda a sua senha."
      breadcrumbs={[{ label: 'Configurações', href: '/admin' }, { label: 'Integrações' }]}
    >
      <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-2">
        <ContaAzulCard />
        <ContaAzulCostCentersCard />
        <OneDriveDoComercialCard />
      </div>
    </AppLayout>
  );
}
