/**
 * Uma tela por parâmetro da empresa (antes eram nove abas dentro do "Portal do Admin").
 *
 * O cabeçalho do título e da descrição vive aqui, no `AppLayout`, como em toda página do
 * sistema — por isso o componente de dentro não repete o próprio nome. Ver `sidebar-nav.ts`.
 *
 * A validade padrão do orçamento (US-0058) entra na coluna da direita, como mais uma parte do
 * Salvar único da tela (US-0069/US-0075).
 */
import { AppLayout } from '@/components/layout/AppLayout';
import { FinancialSettingsForm } from '@/components/settings/FinancialSettingsForm';
import { PortfolioGoalsForm } from '@/components/settings/PortfolioGoalsForm';
import { ValidadeDoOrcamentoForm } from '@/components/settings/ValidadeDoOrcamentoForm';

export default function AdminFinanceiro() {
  return (
    <AppLayout
      title="Financeiro"
    >
      <FinancialSettingsForm>
        <PortfolioGoalsForm />
        <ValidadeDoOrcamentoForm />
      </FinancialSettingsForm>
    </AppLayout>
  );
}
