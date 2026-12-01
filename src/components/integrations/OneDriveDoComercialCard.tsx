import { useState } from 'react';
import { FolderOpen, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { MicrosoftLogo } from '@/components/auth/MicrosoftLogo';
import { OneDriveRootPicker } from '@/components/projects/detail/OneDriveRootPicker';
import { useLigarPastaDoComercial, usePastaDoComercial } from '@/hooks/useItensDoEstudo';
import { useMicrosoftConnection } from '@/hooks/useMicrosoftGraph';
import { formatDate } from '@/lib/formatters';

function Pasta({ caminho, ligadaEm }: { caminho: string | null; ligadaEm: string | null }) {
  return (
    <dl className="-mt-2 text-sm">
      <div className="flex min-h-[48px] items-center justify-between gap-4 py-2">
        <dt className="text-muted-foreground">Pasta</dt>
        <dd className="flex min-w-0 items-center gap-2 font-mono text-[13px]">
          <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{caminho ?? 'Nenhuma pasta escolhida'}</span>
        </dd>
      </div>
      {ligadaEm && (
        <div className="flex min-h-[48px] items-center justify-between gap-4 border-t py-2">
          <dt className="text-muted-foreground">Desde</dt>
          <dd className="font-mono text-[13px]">{formatDate(ligadaEm)}</dd>
        </div>
      )}
    </dl>
  );
}

/**
 * Pasta do Comercial no OneDrive (US-0053): dentro dela o Pulse cria uma pasta por empresa para os
 * arquivos do Estudo da conta. O admin escolhe uma vez; trocar não move as pastas já criadas.
 */
export function OneDriveDoComercialCard() {
  const { data: pasta, isLoading } = usePastaDoComercial();
  const ligar = useLigarPastaDoComercial();
  const microsoft = useMicrosoftConnection();
  const [escolhendo, setEscolhendo] = useState(false);
  const acao = microsoft.isConnected ? (
    <Button variant="outline" size="sm" onClick={() => setEscolhendo(true)}>{pasta ? 'Trocar pasta' : 'Escolher pasta'}</Button>
  ) : (
    <Button variant="outline" size="sm" onClick={microsoft.connect} disabled={microsoft.isConnecting || !microsoft.isConfigured}>
      {microsoft.isConnecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <MicrosoftLogo className="mr-2 h-4 w-4" />}
      Conectar Microsoft
    </Button>
  );
  return (
    <Card className="flex flex-col">
      <CardHeader className="border-b px-4 py-3">
        <CardTitle className="text-sm font-semibold">OneDrive do Comercial</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-4">
        {isLoading ? <Skeleton className="h-9 w-64" /> : <Pasta caminho={pasta?.caminho ?? null} ligadaEm={pasta?.ligada_em ?? null} />}
        <div className="-mx-6 mt-auto border-t px-6 pt-4">{acao}</div>
      </CardContent>
      <OneDriveRootPicker
        open={escolhendo}
        onOpenChange={setEscolhendo}
        isSaving={ligar.isPending}
        onConfirm={(folder) => ligar.mutate(folder, { onSuccess: () => setEscolhendo(false) })}
      />
    </Card>
  );
}
