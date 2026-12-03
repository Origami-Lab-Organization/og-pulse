import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { buscarDadosDoMembro } from '@/services/visaoDoMembroService';

/** Equipe, plano e as horas da própria pessoa no projeto, para a tela do membro (US-0086). */
export const useDadosDoMembro = (projectId: string | undefined, mes: Date) => {
  const { employee } = useAuth();
  const chaveDoMes = `${mes.getFullYear()}-${mes.getMonth() + 1}`;
  return useQuery({
    queryKey: ['dados-do-membro', projectId, employee?.id, chaveDoMes],
    queryFn: () => buscarDadosDoMembro(projectId!, mes),
    enabled: !!projectId && !!employee?.id,
  });
};
