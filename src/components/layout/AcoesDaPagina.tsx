import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { LugarDasAcoes, type AlvoDasAcoesContexto, type EncaixeDasAcoesProps, type LugarDasAcoesProps } from '@/types/layout';

/**
 * Id do lugar onde as ações da página aparecem. Só o lugar ativo leva o id: nunca há dois
 * elementos com ele, e `#pulse-acoes-da-pagina` acha sempre onde os botões estão.
 */
export const ALVO_DAS_ACOES_ID = 'pulse-acoes-da-pagina';

const ContextoDoAlvo = createContext<AlvoDasAcoesContexto | null>(null);

/** O que vem antes no documento: a primeira linha da tela ganha das de baixo. */
function primeiroNoDocumento(elementos: HTMLElement[]): HTMLElement | null {
  return elementos.reduce<HTMLElement | null>(
    (primeiro, el) => (!primeiro || el.compareDocumentPosition(primeiro) & Node.DOCUMENT_POSITION_FOLLOWING ? el : primeiro),
    null,
  );
}

/**
 * Guarda os lugares das ações da página (Victor, 02/12/2026). A tela põe um `EncaixeDasAcoes` na
 * sua primeira linha (abas, `BarraDaLista`, cabeçalho do primeiro cartão); o `AppLayout` põe a
 * reserva. Vale o primeiro encaixe, na ordem do documento; sem encaixe, a reserva. Por registro, e
 * não por `getElementById` no mount: abas e cartões montam depois de carregar os dados.
 */
export function ProvedorDasAcoesDaPagina({ children }: { children: ReactNode }) {
  // harness-ok: provedor de composição; a única prop é o conteúdo.
  const [encaixes, setEncaixes] = useState<HTMLElement[]>([]);
  const [reservas, setReservas] = useState<HTMLElement[]>([]);
  const registrar = useCallback((lugar: LugarDasAcoes, elemento: HTMLElement) => {
    const atualizar = lugar === LugarDasAcoes.ENCAIXE ? setEncaixes : setReservas;
    atualizar((atual) => [...atual, elemento]);
    return () => atualizar((atual) => atual.filter((e) => e !== elemento));
  }, []);
  const ativo = primeiroNoDocumento(encaixes) ?? primeiroNoDocumento(reservas);
  const valor = useMemo(() => ({ ativo, registrar }), [ativo, registrar]);
  return <ContextoDoAlvo.Provider value={valor}>{children}</ContextoDoAlvo.Provider>;
}

function LugarDasAcoesDaPagina(props: LugarDasAcoesProps) {
  const { lugar, className } = props;
  const contexto = useContext(ContextoDoAlvo);
  const registrar = contexto?.registrar;
  const [elemento, setElemento] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => (elemento && registrar ? registrar(lugar, elemento) : undefined), [elemento, registrar, lugar]);
  const ativo = !!elemento && contexto?.ativo === elemento;
  return (
    <div
      ref={setElemento}
      id={ativo ? ALVO_DAS_ACOES_ID : undefined}
      data-acoes-da-pagina={lugar}
      className={cn('flex flex-wrap items-center justify-end gap-2 empty:hidden', className)}
    />
  );
}

/** Onde a tela quer as ações: o fim da sua primeira linha. Fica vazio (e some) se não houver ações. */
export function EncaixeDasAcoes(props: EncaixeDasAcoesProps) {
  return <LugarDasAcoesDaPagina lugar={LugarDasAcoes.ENCAIXE} className={props.className} />;
}

/** A linha de reserva do `AppLayout`, alinhada à direita: só recebe ações de tela sem encaixe. */
export function ReservaDasAcoes(props: EncaixeDasAcoesProps) {
  return <LugarDasAcoesDaPagina lugar={LugarDasAcoes.RESERVA} className={props.className} />;
}

/**
 * Põe ações da página ("+ Novo", Salvar, Descartar) no lugar delas a partir de qualquer componente
 * da tela (US-0069). O formulário decide QUANDO ativar (com alteração); o encaixe decide ONDE.
 * Fora do provedor (teste de componente), cai no elemento com o id do alvo.
 */
export function AcoesDaPagina({ children }: { children: ReactNode }) {
  // harness-ok: componente de composição; a única prop é o conteúdo.
  const contexto = useContext(ContextoDoAlvo);
  const [semProvedor, setSemProvedor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!contexto) setSemProvedor(document.getElementById(ALVO_DAS_ACOES_ID));
  }, [contexto]);
  const alvo = contexto ? contexto.ativo : semProvedor;
  return alvo ? createPortal(children, alvo) : null;
}
