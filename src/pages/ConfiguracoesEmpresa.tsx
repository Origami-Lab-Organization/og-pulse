import { useEffect, useRef, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { LogoDaEmpresaDialog } from '@/components/configuracoes/LogoDaEmpresaDialog';
import { PreviaDaEmpresa } from '@/components/configuracoes/PreviaDaEmpresa';
import { FormularioDaEmpresa } from '@/components/configuracoes/FormularioDaEmpresa';
import { useEmpresa, useSalvarEmpresa } from '@/hooks/useEmpresa';
import { EMPRESA_VAZIA, camposQueFaltam, mesmosDados, nomeDeExibicao } from '@/lib/configuracoes/empresa';
import type { DadosDaEmpresa } from '@/types/empresa';

/**
 * Empresa (US-0066, parte 2): a prévia da conta à esquerda e o formulário à direita. Buscar pelo
 * CNPJ preenche razão social, nome fantasia e endereço; o admin revisa e salva. O logo se troca
 * pelo quadrado da prévia. O item "Empresa" da Visão geral só fica pronto com os obrigatórios salvos.
 */

function CarregandoEmpresa() {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <Skeleton className="h-80 w-full lg:w-[340px]" />
      <Skeleton className="h-[520px] min-w-0 flex-1" />
    </div>
  );
}

export default function ConfiguracoesEmpresa() {
  const { data: salvo, isLoading } = useEmpresa();
  const salvar = useSalvarEmpresa();
  const [dados, setDados] = useState<DadosDaEmpresa>(EMPRESA_VAZIA);
  const [daReceita, setDaReceita] = useState(false);
  const [editandoLogo, setEditandoLogo] = useState(false);

  // O logo grava pelo modal (fora do Salvar): ao voltar do banco, só ele entra se houver edição aberta.
  const anterior = useRef<DadosDaEmpresa | null>(null);
  useEffect(() => {
    if (!salvo) return;
    // Lido fora do updater: ele roda no render, quando a ref já aponta para o salvo novo.
    const antes = anterior.current;
    anterior.current = salvo;
    setDados((atual) => (antes && !mesmosDados(atual, antes) ? { ...atual, logo_url: salvo.logo_url } : salvo));
  }, [salvo]);

  const base = salvo ?? EMPRESA_VAZIA;
  const sujo = !mesmosDados({ ...dados, logo_url: base.logo_url }, base);
  const faltando = camposQueFaltam(dados);

  return (
    <AppLayout title="Empresa">
      <BarraDeSalvar
        sujo={sujo}
        salvando={salvar.isPending}
        bloqueado={faltando.length > 0}
        onSalvar={() => salvar.mutate(dados, { onSuccess: () => setDaReceita(false) })}
        onDescartar={() => {
          setDados(base);
          setDaReceita(false);
        }}
      />
      {isLoading ? (
        <CarregandoEmpresa />
      ) : (
        <div className="flex flex-col items-stretch gap-6 lg:flex-row">
          <aside aria-label="Prévia" className="w-full lg:flex lg:w-[340px] lg:shrink-0 lg:flex-col">
            <PreviaDaEmpresa dados={dados} onEditarLogo={() => setEditandoLogo(true)} />
          </aside>

          <Card className="flex w-full min-w-0 flex-1 flex-col gap-6 p-6">
            <FormularioDaEmpresa dados={dados} setDados={setDados} daReceita={daReceita} setDaReceita={setDaReceita} />
          </Card>
        </div>
      )}
      <LogoDaEmpresaDialog open={editandoLogo} onOpenChange={setEditandoLogo} logoUrl={dados.logo_url} nome={nomeDeExibicao(dados)} />
    </AppLayout>
  );
}
