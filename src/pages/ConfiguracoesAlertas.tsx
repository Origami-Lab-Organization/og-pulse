import { FormProvider } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { AbasDosAlertas } from '@/components/configuracoes/alertas/AbasDosAlertas';
import { useFormularioDeAlertas } from '@/hooks/useFormularioDeAlertas';
import { lerAbaDosAlertas, parametrosDaAbaDosAlertas } from '@/lib/configuracoes/alertas';

/**
 * Configurações › Alertas (US-0073): os avisos automáticos do Pulse num lugar só, cada um com
 * ligado, horário no fuso da empresa e quem recebe, e o prazo da renovação por linha e serviço
 * (US-0098), em três abas (05/12/2026). A aba mora na URL (`?aba=avisos`, `?aba=renovacao`), para o
 * voltar do navegador respeitar. O formulário é um só: o Salvar fica na linha das abas.
 */
export default function ConfiguracoesAlertas() {
  const { form, salvar, descartar, salvando, carregando, erro, perfis, fuso } = useFormularioDeAlertas();
  const [params, setParams] = useSearchParams();

  if (carregando) {
    return (
      <AppLayout title="Alertas">
        <div className="grid gap-4">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </AppLayout>
    );
  }

  const sujo = form.formState.isDirty;
  return (
    <AppLayout title="Alertas">
      <FormProvider {...form}>
        <BarraDeSalvar sujo={sujo} salvando={salvando} bloqueado={erro} onSalvar={salvar} onDescartar={descartar} />
        <AbasDosAlertas
          aba={lerAbaDosAlertas(params)}
          travadas={sujo || salvando}
          fuso={fuso}
          perfis={perfis}
          onAba={(aba) => setParams(parametrosDaAbaDosAlertas(aba))}
        />
      </FormProvider>
    </AppLayout>
  );
}
