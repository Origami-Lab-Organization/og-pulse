import { ArrowLeftRight, Pencil, Plus, Power, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ROTULO_DA_ACAO, SELO_DO_TIPO, gruposDeAcoes, subtituloDoDia, tituloDoDia } from '@/lib/configuracoes/calendarioDoAno';
import { AcaoDoDia, type AcoesDoDiaProps, type GrupoDeAcoesProps, type RegistroDoDia } from '@/types/feriadosCalendario';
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

function SeloDoRegistro({ registro }: { registro: RegistroDoDia }) {
  return <Badge className={cn('border-transparent', CLASSE_DO_SELO[registro.tipo])}>{SELO_DO_TIPO[registro.tipo]}</Badge>;
}

function CabecalhoDoGrupo({ registro }: { registro: RegistroDoDia }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 pt-1">
      <span className="text-sm font-medium">{registro.feriado.name}</span>
      <SeloDoRegistro registro={registro} />
      {registro.era && <span className="text-xs text-muted-foreground">era {registro.era}</span>}
    </div>
  );
}

/** As ações de um registro do dia (ou as de criar no dia, sem registro), com o nome dele como rótulo. */
function GrupoDeAcoes(props: GrupoDeAcoesProps) {
  const { grupo, comCabecalho, onAcao } = props;
  const feriado = grupo.registro?.feriado ?? null;
  return (
    <div role="group" aria-label={feriado?.name} className="flex flex-col gap-0.5">
      {comCabecalho && grupo.registro && <CabecalhoDoGrupo registro={grupo.registro} />}
      {grupo.acoes.map((acao) => {
        const Icone = ICONE_DA_ACAO[acao];
        return (
          <Button
            key={acao}
            type="button"
            variant="ghost"
            size="sm"
            className={cn('justify-start', acao === AcaoDoDia.REMOVER && 'text-destructive hover:text-destructive')}
            onClick={() => onAcao(acao, feriado)}
          >
            <Icone aria-hidden className="h-4 w-4" />
            {ROTULO_DA_ACAO[acao]}
          </Button>
        );
      })}
    </div>
  );
}

/**
 * As ações de um dia, no Popover aberto pelo clique (US-0078): o que se faz depende do tipo de cada
 * registro do dia. Dia com mais de um feriado ou folga mostra um grupo por registro, para que nenhum
 * fique sem Editar, Remover, Trocar o dia ou Ligar.
 */
export function AcoesDoDia(props: AcoesDoDiaProps) {
  const { dia, onAcao } = props;
  const [unico, ...outros] = dia.registros;
  const subtitulo = subtituloDoDia(dia);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{tituloDoDia(dia)}</span>
        {unico && !outros.length && <SeloDoRegistro registro={unico} />}
      </div>
      {subtitulo && <span className="text-xs text-muted-foreground">{subtitulo}</span>}
      {gruposDeAcoes(dia).map((grupo, i) => (
        <GrupoDeAcoes key={grupo.registro?.feriado.id ?? i} grupo={grupo} comCabecalho={outros.length > 0} onAcao={onAcao} />
      ))}
    </div>
  );
}
