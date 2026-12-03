import { useId, useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { BotaoDeConfirmarProps, ConfirmarAcaoProps } from '@/types/botoes';
import { rotuloParaSair } from '@/lib/botoes';

/** Aberto controlado pela tela quando ela passa `aberto`; senão, pelo próprio componente. */
function useAberto(aberto: boolean | undefined, onAbertoChange: ConfirmarAcaoProps['onAbertoChange']) {
  const [interno, setInterno] = useState(false);
  const controlado = aberto !== undefined;
  const mudar = (valor: boolean) => {
    if (!controlado) setInterno(valor);
    onAbertoChange?.(valor);
  };
  return [controlado ? aberto : interno, mudar] as const;
}

/**
 * O verbo à direita. Travado com motivo, o motivo vai numa dica: o botão desativado não recebe
 * foco nem mouse, então quem recebe é o invólucro, que o leitor de tela também anuncia.
 */
function BotaoDeConfirmar(props: BotaoDeConfirmarProps) {
  const { rotulo, perigo, carregando, desativado, motivoDesativado, onClick } = props;
  const idDoMotivo = useId();
  const comMotivo = Boolean(desativado && motivoDesativado);
  const botao = (
    <Button
      type="button"
      variant={perigo ? 'destructive' : 'default'}
      carregando={carregando}
      disabled={desativado}
      aria-describedby={comMotivo ? idDoMotivo : undefined}
      onClick={onClick}
    >
      {rotulo}
    </Button>
  );
  if (!comMotivo) return botao;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {botao}
            <span id={idDoMotivo} className="sr-only">{motivoDesativado}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{motivoDesativado}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * A confirmação única do sistema (padrão de botões, 02/12/2026): título em pergunta, corpo curto
 * opcional, o botão de sair (secundário, com o foco inicial) e o verbo à direita, vermelho quando `perigo`.
 * Enquanto `onConfirmar` roda, o botão fica carregando; ao terminar, fecha; se falhar, fica aberto.
 */
export function ConfirmarAcao(props: ConfirmarAcaoProps) {
  const { titulo, descricao, rotuloConfirmar, perigo = true, onConfirmar, gatilho, children } = props;
  const [aberto, mudarAberto] = useAberto(props.aberto, props.onAbertoChange);
  const [executando, setExecutando] = useState(false);
  const carregando = executando || Boolean(props.carregando);

  const confirmar = async () => {
    setExecutando(true);
    try {
      await onConfirmar();
      mudarAberto(false);
    } catch {
      // Quem chama já avisa o erro (toast da mutação); a confirmação fica aberta para tentar de novo.
    } finally {
      setExecutando(false);
    }
  };

  return (
    <AlertDialog open={aberto} onOpenChange={mudarAberto}>
      {gatilho && <AlertDialogTrigger asChild>{gatilho}</AlertDialogTrigger>}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          {/* Sem corpo, a pergunta é a descrição do leitor de tela; nada a mais na tela. */}
          <AlertDialogDescription className={descricao ? undefined : 'sr-only'}>{descricao ?? titulo}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={executando}>{rotuloParaSair(rotuloConfirmar)}</AlertDialogCancel>
          <BotaoDeConfirmar
            rotulo={rotuloConfirmar}
            perigo={perigo}
            carregando={carregando}
            desativado={props.confirmarDesativado}
            motivoDesativado={props.motivoDesativado}
            onClick={() => void confirmar()}
          />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
