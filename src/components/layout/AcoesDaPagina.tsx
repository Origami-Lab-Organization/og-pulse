import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Id do lugar, na barra do topo, onde as ações da página aparecem. */
export const ALVO_DAS_ACOES_ID = 'pulse-acoes-da-pagina';

/**
 * Põe ações na barra do topo a partir de qualquer componente da página (US-0069).
 *
 * As telas de Configurações têm o formulário dentro de um componente e o título na barra do
 * `AppLayout`. Sem isto, "Salvar" ou fica no fim do formulário (cada tela num lugar) ou o estado
 * do formulário tem de subir até a página só para chegar à barra. Assim o formulário decide
 * QUANDO mostrar (só com alteração) e a barra decide ONDE.
 */
export function AcoesDaPagina({ children }: { children: ReactNode }) {
  // harness-ok: componente de composição; a única prop é o conteúdo.
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setAlvo(document.getElementById(ALVO_DAS_ACOES_ID));
  }, []);
  return alvo ? createPortal(children, alvo) : null;
}
