import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RodapeDoPasso } from '@/components/configuracoes/inicial/RodapeDoPasso';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { CONFIGURACAO_MINIMA_KEY } from '@/hooks/useConfiguracaoMinima';
import { ROTULO_DA_COBRANCA } from '@/lib/configuracoes/configuracaoInicial';
import { FORMAS_VENDIDAS } from '@/lib/formasDeReceita.constants';
import { cn } from '@/lib/utils';
import { configuracaoInicialService } from '@/services/configuracaoInicialService';
import type { BotaoDeFormaProps, PassoInicialProps, ServicoInicial } from '@/types/configuracaoInicial';
import type { FormaDeReceita } from '@/types/serviceRevenueModel';

/**
 * Passo 4, O que vocês vendem: nome e forma de cobrança; cada serviço grava ao adicionar, ativo, na
 * linha "Geral" (US-0067). Sem forma de cobrança, não adiciona.
 */

const FORMA = 'inline-flex h-[30px] items-center rounded-full border px-3 text-[13px] font-medium';

function BotaoDeForma(props: BotaoDeFormaProps) {
  const { forma, ligada, onAlternar } = props;
  return (
    <button
      type="button"
      aria-pressed={ligada}
      onClick={() => onAlternar(forma)}
      className={cn(FORMA, ligada ? 'border-primary bg-accent-subtle text-primary-deep' : 'bg-card text-muted-foreground')}
    >
      {ROTULO_DA_COBRANCA[forma]}
    </button>
  );
}

function alternar(formas: FormaDeReceita[], forma: FormaDeReceita): FormaDeReceita[] {
  return formas.includes(forma) ? formas.filter((f) => f !== forma) : [...formas, forma];
}

function useServicosIniciais() {
  const { employee } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [servicos, setServicos] = useState<ServicoInicial[]>([]);
  const aoMudar = () => {
    queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_MINIMA_KEY] });
    queryClient.invalidateQueries({ queryKey: ['services'] });
  };
  const falhou = (e: Error) => toast({ title: 'Não foi possível salvar o serviço', description: e.message, variant: 'destructive' });
  const criar = useMutation({
    mutationFn: (novo: { nome: string; formas: FormaDeReceita[] }) => configuracaoInicialService.criarServico(employee!.tenant_id, novo),
    onSuccess: (s) => {
      setServicos((atual) => [...atual, s]);
      aoMudar();
    },
    onError: falhou,
  });
  const remover = useMutation({
    mutationFn: (id: string) => configuracaoInicialService.removerServico(id),
    onSuccess: (_, id) => {
      setServicos((atual) => atual.filter((s) => s.id !== id));
      aoMudar();
    },
    onError: falhou,
  });
  return { servicos, criar, remover };
}

export function PassoServicos(props: PassoInicialProps) {
  const { onConcluir, onVoltar, onPular } = props;
  const { servicos, criar, remover } = useServicosIniciais();
  const [nome, setNome] = useState('');
  const [formas, setFormas] = useState<FormaDeReceita[]>([]);
  const completo = !!nome.trim() && formas.length > 0;

  const adicionar = (depois?: () => void) =>
    criar.mutate(
      { nome, formas },
      {
        onSuccess: () => {
          setNome('');
          setFormas([]);
          depois?.();
        },
      },
    );

  return (
    <>
      <DialogTitle className="text-xl">O que vocês vendem</DialogTitle>
      {servicos.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3.5 py-3">
          <span className="flex-[1_1_180px] font-semibold">{s.nome}</span>
          {s.formas.map((f) => (
            <span key={f} className={cn(FORMA, 'border-primary bg-accent-subtle text-primary-deep')}>
              {ROTULO_DA_COBRANCA[f]}
            </span>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive"
            aria-label={`Remover ${s.nome}`}
            disabled={remover.isPending}
            onClick={() => remover.mutate(s.id)}
          >
            <Trash2 aria-hidden className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <div className="grid gap-2.5 rounded-lg bg-muted/60 p-3.5">
        <div className="grid gap-1.5">
          <Label htmlFor="inicial-servico" className="text-xs text-muted-foreground">
            Serviço
          </Label>
          <Input id="inicial-servico" value={nome} onChange={(e) => setNome(e.target.value)} className="bg-card" />
        </div>
        <div role="group" aria-label="Forma de cobrança" className="flex flex-wrap gap-1.5">
          {FORMAS_VENDIDAS.map((f) => (
            <BotaoDeForma key={f} forma={f} ligada={formas.includes(f)} onAlternar={(x) => setFormas((a) => alternar(a, x))} />
          ))}
        </div>
        <div>
          <Button type="button" variant="outline" size="sm" disabled={!completo || criar.isPending} onClick={() => adicionar()}>
            <Plus aria-hidden className="h-4 w-4" />
            Adicionar serviço
          </Button>
        </div>
      </div>
      <RodapeDoPasso
        onVoltar={onVoltar}
        onPular={onPular}
        onConfirmar={() => (completo ? adicionar(onConcluir) : onConcluir())}
        confirmar="Concluir"
        podeConfirmar={servicos.length > 0 || completo}
        confirmando={criar.isPending}
      />
    </>
  );
}
