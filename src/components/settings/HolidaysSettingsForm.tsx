import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { useAjustarFeriadoNacional, useFeriadosDaConfiguracao } from '@/hooks/useHolidays';
import type { Holiday } from '@/types/holiday';
import { AcaoDoDia, VisaoDosFeriados, type DiaDoCalendario, type NovoAvulsoNoDia } from '@/types/feriadosCalendario';
import { MudarDataDoFeriadoDialog } from './MudarDataDoFeriadoDialog';
import { HolidayFormDialog } from './HolidayFormDialog';
import { DeleteHolidayDialog } from './DeleteHolidayDialog';
import { CalendarioDoAno } from './feriados/CalendarioDoAno';
import { ListaDeFeriados } from './feriados/ListaDeFeriados';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { BarraDaLista } from '@/components/layout/BarraDaLista';
import { anosDoCalendario, feriadosDoAno } from '@/lib/configuracoes/feriadosDoAno';
import {
  lerVisao,
  montarCalendarioDoAno,
  novoAvulsoNoDia,
  parametrosDaVisao,
  textoDosTotais,
  totaisDoAno,
} from '@/lib/configuracoes/calendarioDoAno';

const OPCOES_DA_VISAO = [
  { valor: VisaoDosFeriados.CALENDARIO, rotulo: 'Calendário' },
  { valor: VisaoDosFeriados.LISTA, rotulo: 'Lista' },
];

/** Os três diálogos da tela: criar/editar, remover e trocar o dia do nacional. */
function useDialogosDosFeriados() {
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<Holiday | null>(null);
  const [novo, setNovo] = useState<NovoAvulsoNoDia | null>(null);
  const [removerAberto, setRemoverAberto] = useState(false);
  const [removendo, setRemovendo] = useState<Holiday | null>(null);
  const [mudandoData, setMudandoData] = useState<Holiday | null>(null);

  const abrirFormulario = (feriado: Holiday | null, noDia: NovoAvulsoNoDia | null) => {
    setEditando(feriado);
    setNovo(noDia);
    setFormAberto(true);
  };
  const remover = (feriado: Holiday) => {
    setRemovendo(feriado);
    setRemoverAberto(true);
  };
  return {
    formulario: { open: formAberto, onOpenChange: setFormAberto, holiday: editando, titulo: novo?.titulo, inicial: novo?.valores },
    remocao: { open: removerAberto, onOpenChange: setRemoverAberto, holiday: removendo },
    mudancaDeData: { feriado: mudandoData, onOpenChange: (aberto: boolean) => !aberto && setMudandoData(null) },
    criar: (noDia: NovoAvulsoNoDia | null) => abrirFormulario(null, noDia),
    editar: (feriado: Holiday) => abrirFormulario(feriado, null),
    remover,
    mudarData: setMudandoData,
  };
}

type Dialogos = ReturnType<typeof useDialogosDosFeriados>;

/** O que cada ação do Popover do dia faz: abrir um diálogo ou ligar/desligar o nacional ali mesmo. */
function useAcoesDoCalendario(dialogos: Dialogos) {
  const ajustar = useAjustarFeriadoNacional();
  const ligar = (feriado: Holiday, ligado: boolean) => ajustar.mutate({ id: feriado.id, mudanca: { is_active: ligado } });
  const comFeriado = (fazer: (feriado: Holiday) => void) => (dia: DiaDoCalendario) => dia.feriado && fazer(dia.feriado);
  const porAcao: Record<AcaoDoDia, (dia: DiaDoCalendario) => void> = {
    [AcaoDoDia.TROCAR_O_DIA]: comFeriado(dialogos.mudarData),
    [AcaoDoDia.DESLIGAR]: comFeriado((feriado) => ligar(feriado, false)),
    [AcaoDoDia.LIGAR]: comFeriado((feriado) => ligar(feriado, true)),
    [AcaoDoDia.CRIAR_FOLGA]: (dia) => dialogos.criar(novoAvulsoNoDia(AcaoDoDia.CRIAR_FOLGA, dia.data)),
    [AcaoDoDia.CRIAR_FERIADO_DA_CIDADE]: (dia) => dialogos.criar(novoAvulsoNoDia(AcaoDoDia.CRIAR_FERIADO_DA_CIDADE, dia.data)),
    [AcaoDoDia.EDITAR]: comFeriado(dialogos.editar),
    [AcaoDoDia.REMOVER]: comFeriado(dialogos.remover),
  };
  return (acao: AcaoDoDia, dia: DiaDoCalendario) => porAcao[acao](dia);
}

function CalendarioCarregando() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => (
        <Skeleton key={i} className="h-56 w-full rounded-lg" />
      ))}
    </div>
  );
}

/**
 * Feriados e folgas (US-0069, US-0066, US-0078): o ano inteiro num calendário, a visão padrão, ou
 * a Lista de antes. Os nacionais entram sozinhos todo ano; o admin troca o dia (dentro do ano) ou
 * desliga, mas não apaga. Folgas e feriados da cidade são livres.
 */
export function HolidaysSettingsForm() {
  const { data: holidays, isLoading } = useFeriadosDaConfiguracao();
  const anos = useMemo(() => anosDoCalendario(new Date()), []);
  const [ano, setAno] = useState(anos[0]);
  const [params, setParams] = useSearchParams();
  const visao = lerVisao(params);
  const dialogos = useDialogosDosFeriados();
  const onAcao = useAcoesDoCalendario(dialogos);

  const lista = useMemo(() => holidays ?? [], [holidays]);
  const linhas = useMemo(() => feriadosDoAno(lista, ano), [lista, ano]);
  const meses = useMemo(() => montarCalendarioDoAno(lista, ano), [lista, ano]);
  const total = useMemo(() => (isLoading ? null : textoDosTotais(totaisDoAno(lista, ano))), [isLoading, lista, ano]);

  return (
    <>
      <BotaoNovo rotulo="Feriado ou folga" onClick={() => dialogos.criar(null)} />
      <BarraDaLista className="mb-3" comAcoesDaPagina total={total}>
        <ControleSegmentado
          valor={String(ano)}
          opcoes={anos.map((a) => ({ valor: String(a), rotulo: String(a) }))}
          onChange={(v) => setAno(Number(v))}
          rotuloAcessivel="Ano"
          naBarraDaLista
        />
        <ControleSegmentado
          valor={visao}
          opcoes={OPCOES_DA_VISAO}
          onChange={(v) => setParams(parametrosDaVisao(params, v as VisaoDosFeriados), { replace: true })}
          rotuloAcessivel="Visão"
          naBarraDaLista
        />
      </BarraDaLista>

      {visao === VisaoDosFeriados.LISTA && (
        <ListaDeFeriados
          ano={ano}
          linhas={linhas}
          carregando={isLoading}
          onMudarData={dialogos.mudarData}
          onEditar={dialogos.editar}
          onRemover={dialogos.remover}
        />
      )}
      {visao === VisaoDosFeriados.CALENDARIO && (isLoading ? <CalendarioCarregando /> : <CalendarioDoAno ano={ano} meses={meses} onAcao={onAcao} />)}

      <HolidayFormDialog {...dialogos.formulario} />
      <DeleteHolidayDialog {...dialogos.remocao} />
      <MudarDataDoFeriadoDialog {...dialogos.mudancaDeData} />
    </>
  );
}
