import { useState, type ReactNode } from 'react';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import type { AcaoAConfirmar } from '@/types/botoes';

/**
 * Para a tela que confirma várias ações com uma confirmação só (padrão de botões, 02/12/2026):
 * `pedir` abre o `ConfirmarAcao` com a ação da vez; `confirmacao` é o elemento a pôr na tela.
 * A última ação fica guardada enquanto o diálogo fecha, para o texto não sumir na animação.
 */
export function useConfirmarAcao(): { pedir: (acao: AcaoAConfirmar) => void; confirmacao: ReactNode } {
  const [acao, setAcao] = useState<AcaoAConfirmar | null>(null);
  const [aberto, setAberto] = useState(false);
  const pedir = (nova: AcaoAConfirmar) => {
    setAcao(nova);
    setAberto(true);
  };
  const confirmacao = acao ? <ConfirmarAcao {...acao} aberto={aberto} onAbertoChange={setAberto} /> : null;
  return { pedir, confirmacao };
}
