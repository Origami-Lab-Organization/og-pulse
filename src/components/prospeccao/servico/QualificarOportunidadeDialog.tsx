import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useUpdateProspectStage } from '@/hooks/useProspects';
import { useServicoSugerido } from '@/hooks/useServicoDaOportunidade';
import { getProspectStageLabel, opportunityName, type ProspectStage } from '@/types/prospect';
import type { PropsDoQualificar } from '@/types/servicoDaOportunidade';
import { SeletorDeServico } from './SeletorDeServico';

const ETAPA_QUALIFICADA: ProspectStage = 'qualificado';

/**
 * Levar a Oportunidade para "Oportunidade qualificada" (US-0091): escolhe-se o serviço, que já vem
 * com o de maior fit da empresa (ou o que a Oportunidade já tem). Sem serviço, não qualifica; o
 * banco também recusa. A etapa e o serviço vão no mesmo UPDATE.
 */
export function QualificarOportunidadeDialog(props: PropsDoQualificar) {
  const { prospect, open, onOpenChange } = props;
  const mover = useUpdateProspectStage();
  const sugerido = useServicoSugerido(prospect);
  // Nulo enquanto a pessoa não escolhe: vale o da Oportunidade ou o sugerido, que chega quando o
  // catálogo termina de carregar.
  const [escolhido, setEscolhido] = useState<string | null>(null);

  useEffect(() => {
    if (open) setEscolhido(null);
  }, [open, prospect?.id]);

  if (!prospect) return null;
  const servico = escolhido ?? (prospect.service_id || sugerido);

  const qualificar = () =>
    mover.mutate({ id: prospect.id, stage: ETAPA_QUALIFICADA, serviceId: servico }, { onSuccess: () => onOpenChange(false) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{getProspectStageLabel(ETAPA_QUALIFICADA)}</DialogTitle>
          <DialogDescription>{opportunityName(prospect)}</DialogDescription>
        </DialogHeader>
        <SeletorDeServico id="qualificar-servico" rotulo="Serviço" valor={servico} onChange={setEscolhido} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mover.isPending}>
            Cancelar
          </Button>
          <Button onClick={qualificar} disabled={!servico} carregando={mover.isPending}>
            Qualificar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
