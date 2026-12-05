import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { useFitDoCatalogo } from '@/hooks/useFitDoCatalogo';
import { useServicosParaEscolher } from '@/hooks/useServicoDaOportunidade';
import { companyFit } from '@/lib/prospecting/fit';
import { servicoQueDaParaEscolher, servicoSugeridoDoCliente } from '@/lib/prospecting/oportunidadeDoCliente';
import { linkDaOportunidade } from '@/lib/prospecting/rotas';
import { servicoSugerido } from '@/lib/prospecting/servicoDaOportunidade';
import {
  abrirOportunidadeQualificada,
  fetchClienteDaEmpresa,
  fetchExtensoesDoProjeto,
} from '@/services/oportunidadeDoClienteService';
import type { ClienteDaEmpresa, PedidoDaQualificada } from '@/types/oportunidadeDoCliente';
import type { ProspectCompanyDB } from '@/types/prospect';

const CHAVE_DO_CLIENTE = 'cliente-da-empresa';
const CHAVE_DAS_EXTENSOES = 'extensoes-do-projeto';

/** A empresa é cliente? (US-0101) Só pergunta quem pode abrir a Oportunidade. */
export function useClienteDaEmpresa(companyId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [CHAVE_DO_CLIENTE, companyId],
    queryFn: () => fetchClienteDaEmpresa(companyId!),
    enabled: !!companyId && enabled,
  });
}

/** As Oportunidades de extensão abertas do projeto (cenário 7). */
export function useExtensoesDoProjeto(projectId: string) {
  return useQuery({
    queryKey: [CHAVE_DAS_EXTENSOES, projectId],
    queryFn: () => fetchExtensoesDoProjeto(projectId),
  });
}

/** Abre a Oportunidade já qualificada e leva à ficha dela (cenário 3). */
export function useAbrirOportunidadeQualificada() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (pedido: PedidoDaQualificada) => abrirOportunidadeQualificada(pedido),
    onSuccess: (id) => {
      // O quadro abre a ficha pelo link só se a Oportunidade estiver na lista: a guardada não tem a
      // nova, então sai, e o quadro carrega a lista de novo antes de procurar.
      qc.removeQueries({ queryKey: ['prospects'] });
      [['prospect-companies'], ['receita-ficha'], [CHAVE_DAS_EXTENSOES]].forEach((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      );
      navigate(linkDaOportunidade(id));
    },
    onError: (erro) =>
      toast({ title: 'Não deu para abrir a Oportunidade', description: mensagemParaUsuario(erro), variant: 'destructive' }),
  });
}

/**
 * O serviço que já vem na página da empresa (cenário 5): o do projeto mais recente, se ainda dá
 * para escolher; sem ele, o de maior fit, como ao qualificar.
 */
export function useServicoDoCliente(cliente: ClienteDaEmpresa | null | undefined, empresa: ProspectCompanyDB | null): string {
  const opcoes = useServicosParaEscolher();
  const { projetar } = useFitDoCatalogo();
  const deMaiorFit = empresa ? servicoSugerido(projetar(companyFit(empresa, empresa.fomento ?? null))) : '';
  return servicoSugeridoDoCliente(servicoQueDaParaEscolher(cliente?.servicoId, opcoes), deMaiorFit);
}

/** O serviço do projeto, para a extensão (decisão 6), se ainda dá para escolher. */
export function useServicoDoProjeto(serviceLine: string | null): string {
  const opcoes = useServicosParaEscolher();
  return servicoQueDaParaEscolher(serviceLine, opcoes);
}
