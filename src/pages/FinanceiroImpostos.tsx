import { useState } from 'react';
import { Upload } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import { Button } from '@/components/ui/button';
import { AliquotaDialog } from '@/components/financeiro/AliquotaDialog';
import { CartaoDaAliquota } from '@/components/financeiro/CartaoDaAliquota';
import { GuiasDoDas } from '@/components/financeiro/GuiasDoDas';
import { LancarDasDialog } from '@/components/financeiro/LancarDasDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useAliquotaVigente } from '@/hooks/useImpostos';
import type { DasDoMes } from '@/types/impostos';

/**
 * Financeiro › Impostos (US-0072). Só Simples Nacional. A alíquota do mês vale nos orçamentos; o
 * DAS do mês, enviado em PDF ou informado, atualiza a alíquota para os próximos. Lê quem tem
 * `financeiro:ler`; lança e muda a alíquota quem tem `impostos:editar` (20261202217000).
 */
export default function FinanceiroImpostos() {
  const { can } = useAuth();
  const podeEditar = can('impostos:editar');
  const { data: vigente } = useAliquotaVigente();
  const [lancando, setLancando] = useState(false);
  const [corrigindo, setCorrigindo] = useState<DasDoMes | null>(null);
  const [editandoAliquota, setEditandoAliquota] = useState(false);

  return (
    <AppLayout title="Impostos">
      {podeEditar && (
        <AcoesDaPagina>
          <Button size="sm" onClick={() => setLancando(true)}>
            <Upload className="h-4 w-4" />
            Lançar DAS
          </Button>
        </AcoesDaPagina>
      )}
      <div className="grid items-stretch gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <CartaoDaAliquota podeEditar={podeEditar} onEditar={() => setEditandoAliquota(true)} />
        <GuiasDoDas podeEditar={podeEditar} onEditar={setCorrigindo} />
      </div>
      <LancarDasDialog
        open={lancando || !!corrigindo}
        das={corrigindo}
        onOpenChange={(aberto) => {
          if (aberto) return;
          setLancando(false);
          setCorrigindo(null);
        }}
      />
      <AliquotaDialog open={editandoAliquota} onOpenChange={setEditandoAliquota} atual={vigente?.aliquota ?? null} />
    </AppLayout>
  );
}
