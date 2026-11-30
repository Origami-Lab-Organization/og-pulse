import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useMaskedCurrency } from '@/contexts/HideValuesContext';
import { useAditivos, useDecidirAditivo } from '@/hooks/useAditivos';
import { ROTULO_DO_STATUS_DO_ADITIVO } from '@/lib/projetos/aditivo.constants';
import { detalheDoAditivo, podeRegistrarAditivo } from '@/lib/projetos/aditivo';
import { cn } from '@/lib/utils';
import type { PropsDoAditivo, PropsDosAditivosDoProjeto } from '@/types/aditivo';
import { RegistrarAditivoDialog } from './RegistrarAditivoDialog';

function Decisao(props: { id: string }) {
  const { id } = props;
  const decidir = useDecidirAditivo();
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  if (recusando) {
    return (
      <div className="mt-2 space-y-2">
        <Textarea aria-label="Motivo da recusa" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setRecusando(false)}>Voltar</Button>
          <Button size="sm" variant="destructive" disabled={!motivo.trim() || decidir.isPending}
            onClick={() => decidir.mutate({ id, aprovar: false, motivo: motivo.trim() })}>Recusar</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-2 flex justify-end gap-2">
      <Button size="sm" variant="outline" onClick={() => setRecusando(true)}>Recusar</Button>
      <Button size="sm" disabled={decidir.isPending} onClick={() => decidir.mutate({ id, aprovar: true, motivo: null })}>Aprovar</Button>
    </div>
  );
}

function Desfecho(props: PropsDoAditivo) {
  const { aditivo: a, podeDecidir } = props;
  if (a.status === 'recusado') return <p className="mt-1 text-xs text-muted-foreground">{a.motivo_da_recusa}</p>;
  if (a.status === 'aguardando_admin' && podeDecidir) return <Decisao id={a.id} />;
  return null;
}

function Aditivo(props: PropsDoAditivo) {
  const { aditivo: a } = props;
  const formatCurrency = useMaskedCurrency();
  return (
    <li className="border-b py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3 text-sm">
        <div className="min-w-0">
          <p className="font-medium">{a.motivo}</p>
          <p className="text-xs text-muted-foreground">{detalheDoAditivo(a)}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className={cn('font-semibold tabular-nums', a.valor < 0 && 'text-destructive')}>{formatCurrency(a.valor)}</p>
          <p className={cn('text-xs', a.status === 'recusado' && 'text-destructive')}>{ROTULO_DO_STATUS_DO_ADITIVO[a.status]}</p>
        </div>
      </div>
      <Desfecho {...props} />
    </li>
  );
}

/** Aditivos do projeto (US-0064), na Visão Geral: a lista e o "Registrar aditivo" do GP. */
export function AditivosDoProjeto(props: PropsDosAditivosDoProjeto) {
  const { project, podeGerir } = props;
  const { can } = useAuth();
  const aditivos = useAditivos(project.id).data ?? [];
  const [aberto, setAberto] = useState(false);
  const podeRegistrar = podeRegistrarAditivo(podeGerir, project.budget_id, can('projeto:registrar-aditivo'));
  if (aditivos.length === 0 && !podeRegistrar) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between p-5 pb-3">
        <CardTitle className="text-sm font-semibold">Aditivos</CardTitle>
        {podeRegistrar && <Button size="sm" variant="outline" onClick={() => setAberto(true)}>Registrar aditivo</Button>}
      </CardHeader>
      {aditivos.length > 0 && (
        <CardContent className="p-5 pt-0">
          <ul>{aditivos.map((a) => <Aditivo key={a.id} aditivo={a} podeDecidir={can('aditivo:aprovar-fora-da-regra')} />)}</ul>
        </CardContent>
      )}
      <RegistrarAditivoDialog project={project} open={aberto} onOpenChange={setAberto} />
    </Card>
  );
}
