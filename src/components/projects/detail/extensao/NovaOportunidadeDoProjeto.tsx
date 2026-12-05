import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OportunidadeQualificadaDialog } from '@/components/prospeccao/cliente/OportunidadeQualificadaDialog';
import { useServicoDoProjeto } from '@/hooks/useOportunidadeDoCliente';
import { nomeDaExtensao, projetoAbreExtensao } from '@/lib/prospecting/oportunidadeDoCliente';
import { TipoDaPorta, type PropsDaNovaOportunidadeDoProjeto } from '@/types/oportunidadeDoCliente';

/**
 * "Nova Oportunidade" no projeto (US-0101, decisão 6): a extensão, já qualificada, para quem gere o
 * projeto de cliente em andamento. Vem com o nome "Extensão — <projeto>", o serviço do projeto e o GP
 * como responsável, tudo trocável.
 */
export function NovaOportunidadeDoProjeto({ projeto, podeGerir }: PropsDaNovaOportunidadeDoProjeto) {
  const [aberta, setAberta] = useState(false);
  const servicoId = useServicoDoProjeto(projeto.service_line);
  if (!podeGerir || !projetoAbreExtensao(projeto)) return null;
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setAberta(true)}>
        <Plus />
        Nova Oportunidade
      </Button>
      <OportunidadeQualificadaDialog
        porta={{ tipo: TipoDaPorta.PROJETO, projectId: projeto.id }}
        titulo={projeto.name}
        inicial={{ servicoId, ownerId: projeto.manager_id, nome: nomeDaExtensao(projeto.name) }}
        aberta={aberta}
        onAbertaChange={setAberta}
      />
    </>
  );
}
