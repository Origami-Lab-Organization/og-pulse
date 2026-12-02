import { Check, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfiguracaoMinima } from '@/hooks/useConfiguracaoMinima';
import { useEmpresa } from '@/hooks/useEmpresa';
import { nomeDeExibicao } from '@/lib/configuracoes/empresa';
import type { CabecalhoDoResumoProps, ColunaDoResumoProps, ResumoDaConfiguracaoProps } from '@/types/configuracaoInicial';

/** O que ficou pronto e o que falta, com o caminho para as Configurações (US-0067). */

function ColunaDoResumo(props: ColunaDoResumoProps) {
  const { titulo, itens, pronto } = props;
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
      {itens.map((i) => (
        <div key={i} className="flex items-center gap-2.5 border-t py-2.5 text-sm first-of-type:border-t-0">
          {pronto ? (
            <Check aria-hidden className="h-4 w-4 text-primary" />
          ) : (
            <Circle aria-hidden className="h-2.5 w-2.5 fill-warning-emphasis text-warning-emphasis" />
          )}
          {i}
        </div>
      ))}
    </div>
  );
}

function CabecalhoDoResumo(props: CabecalhoDoResumoProps) {
  const { estado } = props;
  const { data: empresa } = useEmpresa();
  const progresso = estado?.obrigatorios ? Math.round((estado.prontos / estado.obrigatorios) * 100) : 0;
  return (
    <>
      <div className="flex items-baseline gap-2.5">
        <DialogTitle className="flex-1 text-xl">{empresa ? nomeDeExibicao(empresa) : 'Sua conta'}</DialogTitle>
        {estado && (
          <span className="font-mono text-xl font-semibold">
            {estado.prontos} de {estado.obrigatorios}
          </span>
        )}
      </div>
      <div className="h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${progresso}%` }} />
      </div>
    </>
  );
}

export function ResumoDaConfiguracao(props: ResumoDaConfiguracaoProps) {
  const { onIrParaOPulse, onTerminarNasConfiguracoes } = props;
  const { estado } = useConfiguracaoMinima();
  const obrigatorios = (estado?.itens ?? []).filter((e) => e.item.obrigatorio);
  return (
    <>
      <CabecalhoDoResumo estado={estado} />
      {estado ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <ColunaDoResumo titulo="Pronto" pronto itens={obrigatorios.filter((e) => e.pronto).map((e) => e.item.titulo)} />
          <ColunaDoResumo titulo="Falta" pronto={false} itens={obrigatorios.filter((e) => !e.pronto).map((e) => e.item.titulo)} />
        </div>
      ) : (
        <Skeleton className="h-40 w-full" />
      )}
      <div className="mt-1 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onIrParaOPulse}>
          Ir para o Pulse
        </Button>
        <Button type="button" onClick={onTerminarNasConfiguracoes}>
          Terminar nas configurações
        </Button>
      </div>
    </>
  );
}
