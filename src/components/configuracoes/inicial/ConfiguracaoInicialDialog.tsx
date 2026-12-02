import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog';
import { IndicadorDePassos } from '@/components/configuracoes/inicial/IndicadorDePassos';
import { PassoAliquota } from '@/components/configuracoes/inicial/PassoAliquota';
import { PassoEmpresa } from '@/components/configuracoes/inicial/PassoEmpresa';
import { PassoServicos } from '@/components/configuracoes/inicial/PassoServicos';
import { PassoTime } from '@/components/configuracoes/inicial/PassoTime';
import { ResumoDaConfiguracao } from '@/components/configuracoes/inicial/ResumoDaConfiguracao';
import { useConfiguracaoInicial } from '@/hooks/useConfiguracaoInicial';
import { passoAnterior, proximoPasso } from '@/lib/configuracoes/configuracaoInicial';
import {
  PassoDaConfiguracaoInicial,
  type ConfiguracaoInicialDialogProps,
  type ConteudoDoPassoProps,
  type PassoInicialProps,
} from '@/types/configuracaoInicial';

/**
 * Configuração inicial da conta nova (US-0067): na primeira entrada do super-admin, um diálogo sobre
 * o Pulse com Empresa, Alíquota do mês, Você no time e O que vocês vendem, e o resumo no fim. Cada
 * passo grava ao confirmar; todo passo pula, menos a Empresa. Fechar a qualquer momento (Esc ou X)
 * grava a marca de "vista", e o tour da ADR-0032 abre em seguida.
 */

const PASSOS: Record<Exclude<PassoDaConfiguracaoInicial, PassoDaConfiguracaoInicial.RESUMO>, (p: PassoInicialProps) => JSX.Element> = {
  [PassoDaConfiguracaoInicial.EMPRESA]: PassoEmpresa,
  [PassoDaConfiguracaoInicial.ALIQUOTA]: PassoAliquota,
  [PassoDaConfiguracaoInicial.TIME]: PassoTime,
  [PassoDaConfiguracaoInicial.SERVICOS]: PassoServicos,
};

function ConteudoDoPasso(props: ConteudoDoPassoProps) {
  const { passo, ir, fechar } = props;
  if (passo === PassoDaConfiguracaoInicial.RESUMO) {
    return <ResumoDaConfiguracao onIrParaOPulse={() => fechar()} onTerminarNasConfiguracoes={() => fechar('/configuracoes')} />;
  }
  const Passo = PASSOS[passo];
  const empresa = passo === PassoDaConfiguracaoInicial.EMPRESA;
  return (
    <>
      <IndicadorDePassos atual={passo} />
      <Passo
        onConcluir={() => ir(proximoPasso(passo))}
        onVoltar={empresa ? undefined : () => ir(passoAnterior(passo))}
        onPular={empresa ? undefined : () => ir(proximoPasso(passo))}
      />
    </>
  );
}

export function ConfiguracaoInicialDialog(props: ConfiguracaoInicialDialogProps) {
  const { open, onFechar } = props;
  const navigate = useNavigate();
  const [passo, setPasso] = useState(PassoDaConfiguracaoInicial.EMPRESA);
  const fechar = (destino?: string) => {
    onFechar();
    if (destino) navigate(destino);
  };
  return (
    <Dialog open={open} onOpenChange={(aberto) => !aberto && fechar()}>
      <DialogContent
        className="flex max-h-[90vh] max-w-[600px] flex-col gap-5 overflow-y-auto p-7"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogDescription className="sr-only">Configuração inicial da conta</DialogDescription>
        <ConteudoDoPasso passo={passo} ir={setPasso} fechar={fechar} />
      </DialogContent>
    </Dialog>
  );
}

/** Monta o diálogo quando a conta nova ainda não passou pela configuração inicial. */
export function ConfiguracaoInicial() {
  const { deveAbrir, fechar } = useConfiguracaoInicial();
  if (!deveAbrir) return null;
  return <ConfiguracaoInicialDialog open onFechar={fechar} />;
}
