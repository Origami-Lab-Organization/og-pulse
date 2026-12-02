import { ArrowLeftRight, Pencil, Plus, Power, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ROTULO_DA_ACAO, SELO_DO_TIPO, acoesDoDia, subtituloDoDia, tituloDoDia } from '@/lib/configuracoes/calendarioDoAno';
import { AcaoDoDia, type AcoesDoDiaProps } from '@/types/feriadosCalendario';
import { CLASSE_DO_SELO } from './estiloDoDia';

const ICONE_DA_ACAO: Record<AcaoDoDia, LucideIcon> = {
  [AcaoDoDia.TROCAR_O_DIA]: ArrowLeftRight,
  [AcaoDoDia.DESLIGAR]: Power,
  [AcaoDoDia.LIGAR]: Power,
  [AcaoDoDia.CRIAR_FOLGA]: Plus,
  [AcaoDoDia.CRIAR_FERIADO_DA_CIDADE]: Plus,
  [AcaoDoDia.EDITAR]: Pencil,
  [AcaoDoDia.REMOVER]: Trash2,
};

/** As ações de um dia, no Popover aberto pelo clique (US-0078): o que se faz depende do tipo do dia. */
export function AcoesDoDia(props: AcoesDoDiaProps) {
  const { dia, onAcao } = props;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{tituloDoDia(dia)}</span>
        {dia.feriado && (
          <Badge className={cn('border-transparent', CLASSE_DO_SELO[dia.tipo])}>{SELO_DO_TIPO[dia.tipo]}</Badge>
        )}
      </div>
      <span className="text-xs text-muted-foreground">{subtituloDoDia(dia)}</span>
      <div className="flex flex-col gap-0.5">
        {acoesDoDia(dia).map((acao) => {
          const Icone = ICONE_DA_ACAO[acao];
          return (
            <Button
              key={acao}
              type="button"
              variant="ghost"
              size="sm"
              className={cn('justify-start', acao === AcaoDoDia.REMOVER && 'text-destructive hover:text-destructive')}
              onClick={() => onAcao(acao)}
            >
              <Icone aria-hidden className="h-4 w-4" />
              {ROTULO_DA_ACAO[acao]}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
