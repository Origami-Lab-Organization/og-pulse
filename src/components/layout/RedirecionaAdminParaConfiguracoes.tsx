import { Navigate, useLocation } from 'react-router-dom';

/**
 * `/admin/...` virou `/configuracoes/...` (US-0065). Link salvo, favorito e e-mail antigo caem
 * na mesma tela no endereço novo, com a busca da url preservada (`?linha=` do catálogo).
 *
 * O retorno do Conta Azul continua em `/admin/integracoes/conta-azul/retorno`: é o endereço
 * cadastrado no app deles (ADR-0044), e a rota explícita ganha desta.
 */
export function RedirecionaAdminParaConfiguracoes() {
  const { pathname, search } = useLocation();
  const resto = pathname.replace(/^\/admin\/?/, '');
  return <Navigate to={`/configuracoes${resto ? `/${resto}` : ''}${search}`} replace />;
}
