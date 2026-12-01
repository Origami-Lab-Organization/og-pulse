import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AppSidebar } from './AppSidebar';
import { CONFIG_NAV_ITEMS } from './sidebar-nav';
import { CONFIGURACAO_MINIMA_KEY, useConfiguracaoMinima } from '@/hooks/useConfiguracaoMinima';
import { urlsPendentes } from '@/lib/configuracoes/minimoParaFuncionar';

const VOLTAR = { titulo: 'Voltar ao Pulse', url: '/dashboard' };

/**
 * Menu da página de Configurações (US-0065): o mesmo componente do menu do Pulse, com os
 * parâmetros da empresa no lugar do trabalho do dia a dia e a bolinha onde falta algo.
 *
 * Qualquer gravação bem-sucedida nesta página reconta o mínimo para funcionar. É o jeito de
 * o item sair de "Falta" na hora, sem cada formulário precisar saber que a Visão geral existe.
 */
export function ConfiguracoesSidebar() {
  const { estado } = useConfiguracaoMinima();
  const queryClient = useQueryClient();

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === 'updated' && event.action.type === 'success') {
          void queryClient.invalidateQueries({ queryKey: [CONFIGURACAO_MINIMA_KEY] });
        }
      }),
    [queryClient],
  );

  return (
    <AppSidebar
      items={CONFIG_NAV_ITEMS}
      titulo="Configurações"
      voltar={VOLTAR}
      pendentes={urlsPendentes(estado)}
      contadores={estado ? { '/configuracoes': `${estado.prontos}/${estado.obrigatorios}` } : undefined}
    />
  );
}
