import { useEffect, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogTitle } from '@/components/ui/dialog';
import { FormularioDaEmpresa } from '@/components/configuracoes/FormularioDaEmpresa';
import { LogoDaEmpresaDialog } from '@/components/configuracoes/LogoDaEmpresaDialog';
import { RodapeDoPasso } from '@/components/configuracoes/inicial/RodapeDoPasso';
import { useEmpresa, useSalvarEmpresa } from '@/hooks/useEmpresa';
import { EMPRESA_VAZIA, camposQueFaltam, nomeDeExibicao } from '@/lib/configuracoes/empresa';
import type { PassoInicialProps } from '@/types/configuracaoInicial';
import type { DadosDaEmpresa } from '@/types/empresa';

/** Passo 1, Empresa: as mesmas regras da tela Empresa; não se pula (US-0067). */
export function PassoEmpresa(props: PassoInicialProps) {
  const { onConcluir } = props;
  const { data: salvo } = useEmpresa();
  const salvar = useSalvarEmpresa();
  const [dados, setDados] = useState<DadosDaEmpresa>(EMPRESA_VAZIA);
  const [daReceita, setDaReceita] = useState(false);
  const [editandoLogo, setEditandoLogo] = useState(false);

  useEffect(() => {
    if (salvo) setDados((atual) => (atual === EMPRESA_VAZIA ? salvo : { ...atual, logo_url: salvo.logo_url }));
  }, [salvo]);

  return (
    <>
      <div className="flex items-center gap-3">
        <DialogTitle className="flex-1 text-xl">Empresa</DialogTitle>
        <Button type="button" variant="outline" size="sm" onClick={() => setEditandoLogo(true)}>
          <ImageUp aria-hidden className="h-4 w-4" />
          Logo
        </Button>
      </div>
      <FormularioDaEmpresa dados={dados} setDados={setDados} daReceita={daReceita} setDaReceita={setDaReceita} />
      <RodapeDoPasso
        onConfirmar={() => salvar.mutate(dados, { onSuccess: onConcluir })}
        confirmar="Confirmar"
        podeConfirmar={camposQueFaltam(dados).length === 0}
        confirmando={salvar.isPending}
      />
      <LogoDaEmpresaDialog open={editandoLogo} onOpenChange={setEditandoLogo} logoUrl={dados.logo_url} nome={nomeDeExibicao(dados)} />
    </>
  );
}
