import { Navigate, useLocation } from 'react-router-dom';
import { ROTA_DAS_OPORTUNIDADES } from '@/lib/prospecting/rotas';

/**
 * `/comercial/prospeccao` virou `/comercial/oportunidades` (US-0100). Notificação já enviada,
 * favorito e link gerado no banco chegam no endereço novo com a mesma busca da url
 * (`?oportunidade=`, `?contato=`, `?empresa=`, `?aba=metricas`), então a ficha abre igual.
 */
export function RedirecionaParaOportunidades() {
  const { search } = useLocation();
  return <Navigate to={`${ROTA_DAS_OPORTUNIDADES}${search}`} replace />;
}
