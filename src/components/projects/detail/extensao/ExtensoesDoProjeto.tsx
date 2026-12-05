import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useExtensoesDoProjeto } from '@/hooks/useOportunidadeDoCliente';
import { useRotuloDoServico } from '@/hooks/useServicoDaOportunidade';
import { linkDaOportunidade } from '@/lib/prospecting/rotas';
import { getProspectStageLabel } from '@/types/prospect';
import type { ExtensaoDoProjeto, PropsDasExtensoesDoProjeto } from '@/types/oportunidadeDoCliente';

function LinhaDaExtensao({ extensao }: { extensao: ExtensaoDoProjeto }) {
  const servico = useRotuloDoServico(extensao.service_id);
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
      <Link to={linkDaOportunidade(extensao.id)} className="text-sm font-medium text-foreground hover:underline">
        {extensao.title ?? servico ?? 'Oportunidade'}
      </Link>
      <span className="text-xs text-muted-foreground">
        {[getProspectStageLabel(extensao.stage), servico].filter(Boolean).join(' · ')}
      </span>
    </li>
  );
}

/**
 * As Oportunidades de extensão abertas pelo projeto (US-0101, cenário 7), com a etapa e o link para a
 * ficha. A que termina em Ganho ou Perda sai da lista; sem nenhuma aberta, o bloco não aparece.
 */
export function ExtensoesDoProjeto({ projectId }: PropsDasExtensoesDoProjeto) {
  const { data: extensoes = [] } = useExtensoesDoProjeto(projectId);
  if (!extensoes.length) return null;
  return (
    <Card>
      <CardHeader className="p-5 pb-2">
        <CardTitle className="text-sm font-semibold">Oportunidades de extensão</CardTitle>
      </CardHeader>
      <CardContent className="p-5 pt-0">
        <ul className="divide-y">
          {extensoes.map((e) => <LinhaDaExtensao key={e.id} extensao={e} />)}
        </ul>
      </CardContent>
    </Card>
  );
}
