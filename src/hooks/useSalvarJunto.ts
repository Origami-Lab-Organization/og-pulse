import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { ParteDoSalvarJunto, SalvarJuntoAgregado, SalvarJuntoContexto } from '@/types/configuracaoUi';

/** Contexto do `ProvedorDoSalvarJunto` (components/configuracoes/SalvarJunto). */
export const ContextoDoSalvarJunto = createContext<SalvarJuntoContexto | null>(null);

/** Registra uma parte no Salvar da tela. Fora do provedor, não faz nada. */
export function useParteDoSalvarJunto(parte: ParteDoSalvarJunto) {
  const contexto = useContext(ContextoDoSalvarJunto);
  const registrar = contexto?.registrar;
  const marcar = contexto?.marcar;
  const id = useId();
  const atual = useRef(parte);
  useLayoutEffect(() => {
    atual.current = parte;
  });
  const { sujo } = parte;
  const bloqueado = !!parte.bloqueado;
  useEffect(() => registrar?.(id, atual), [registrar, id]);
  useEffect(() => marcar?.(id, { sujo, bloqueado }), [marcar, id, sujo, bloqueado]);
}

const SEM_PROVEDOR: SalvarJuntoAgregado = {
  sujo: false,
  bloqueado: false,
  salvando: false,
  salvar: async () => undefined,
  descartar: () => undefined,
};

/** O Salvar da tela: tem alteração se alguma parte tem. */
export function useSalvarJunto(): SalvarJuntoAgregado {
  return useContext(ContextoDoSalvarJunto) ?? SEM_PROVEDOR;
}
