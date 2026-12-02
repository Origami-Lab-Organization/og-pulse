import { AppLayout } from '@/components/layout/AppLayout';
import { ContaAzulCard } from '@/components/integrations/ContaAzulCard';
import { ContaAzulCostCentersCard } from '@/components/integrations/ContaAzulCostCentersCard';
import { OneDriveDoComercialCard } from '@/components/integrations/OneDriveDoComercialCard';

export default function AdminIntegracoes() {
  return (
    <AppLayout
      title="Integrações"
    >
      <div className="grid gap-4">
        <div className="grid items-stretch gap-4 lg:grid-cols-2">
          <ContaAzulCard />
          <OneDriveDoComercialCard />
        </div>
        <ContaAzulCostCentersCard />
      </div>
    </AppLayout>
  );
}
