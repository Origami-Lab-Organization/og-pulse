import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ContextoDoSalvarJunto } from '@/hooks/useSalvarJunto';
import type { EstadoDaParteDoSalvarJunto, ParteDoSalvarJunto, SalvarJuntoContexto } from '@/types/configuracaoUi';

/**
 * Um Salvar só para uma tela com partes que gravam em lugares diferentes (Financeiro, Victor,
 * 02/12/2026). Cada parte se registra com `useParteDoSalvarJunto`; a tela mostra uma
 * `BarraDeSalvar` com `useSalvarJunto` (ambos em hooks/useSalvarJunto). Salvar chama só as partes
 * com alteração, todas juntas: se uma falha, as outras gravam do mesmo jeito, e a que falhou
 * continua alterada (como no Custo da Hora).
 */

type Referencia = { current: ParteDoSalvarJunto };

export function ProvedorDoSalvarJunto({ children }: { children: ReactNode }) {
  // harness-ok: provedor de composição; a única prop é o conteúdo.
  const partes = useRef(new Map<string, Referencia>());
  const [estados, setEstados] = useState<Record<string, EstadoDaParteDoSalvarJunto>>({});
  const [salvando, setSalvando] = useState(false);

  const registrar = useCallback((id: string, parte: Referencia) => {
    partes.current.set(id, parte);
    return () => {
      partes.current.delete(id);
      setEstados(({ [id]: _removida, ...resto }) => resto);
    };
  }, []);
  const marcar = useCallback(
    (id: string, estado: EstadoDaParteDoSalvarJunto) => setEstados((atual) => ({ ...atual, [id]: estado })),
    [],
  );

  const sujas = useMemo(() => Object.keys(estados).filter((id) => estados[id].sujo), [estados]);

  const salvar = useCallback(async () => {
    const aGravar = sujas.flatMap((id) => partes.current.get(id)?.current ?? []);
    setSalvando(true);
    // Cada parte avisa a própria falha; aqui só se espera todas terminarem.
    await Promise.allSettled(aGravar.map((parte) => parte.salvar()));
    setSalvando(false);
  }, [sujas]);

  const descartar = useCallback(() => sujas.forEach((id) => partes.current.get(id)?.current.descartar()), [sujas]);

  const valor = useMemo<SalvarJuntoContexto>(
    () => ({
      registrar,
      marcar,
      sujo: sujas.length > 0,
      bloqueado: sujas.some((id) => estados[id].bloqueado),
      salvando,
      salvar,
      descartar,
    }),
    [registrar, marcar, sujas, estados, salvando, salvar, descartar],
  );
  return <ContextoDoSalvarJunto.Provider value={valor}>{children}</ContextoDoSalvarJunto.Provider>;
}
