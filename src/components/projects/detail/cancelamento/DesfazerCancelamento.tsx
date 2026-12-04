import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { useDesfazerCancelamento } from '@/hooks/useProjects';
import { rotuloDaFase } from '@/lib/situacaoDoProjeto';
import type { DesfazerCancelamentoProps } from '@/types/situacaoDoProjeto';

/**
 * "Desfazer cancelamento" (US-0095, cenário 6): só o admin (`projeto:reabrir`) vê. O projeto volta à
 * fase em que estava, sem a marca; o banco guarda quem desfez e quando.
 */
export function DesfazerCancelamento(props: DesfazerCancelamentoProps) {
  const { projectId, projectName, fase } = props;
  const desfazer = useDesfazerCancelamento();
  return (
    <ConfirmarAcao
      titulo={`Desfazer o cancelamento de “${projectName}”?`}
      descricao={`O projeto volta a ${rotuloDaFase(fase)}.`}
      rotuloConfirmar="Desfazer cancelamento"
      perigo={false}
      onConfirmar={() => desfazer.mutateAsync(projectId)}
      gatilho={
        <Button size="sm" variant="outline">
          <Undo2 />
          Desfazer cancelamento
        </Button>
      }
    />
  );
}
