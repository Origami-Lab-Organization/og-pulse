import { useState } from 'react';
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
import type { ConfirmarAcaoProps } from '@/types/botoes';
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
          <Button
            type="button"
            variant={perigo ? 'destructive' : 'default'}
            carregando={carregando}
            disabled={props.confirmarDesativado}
            onClick={() => void confirmar()}
          >
            {rotuloConfirmar}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
