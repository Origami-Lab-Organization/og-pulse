import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import type {
  CampoPercentualDoFormProps,
  CampoPercentualFinanceiro,
  ComposicaoDoPrecoProps,
  FinancialSettingsFormProps,
} from '@/types/configuracaoTelas';
import { formatarData, partesDoPreco, percentualBr } from '@/lib/configuracoes/composicaoDoPreco';
import {
  useFinancialSettings,
  useFinancialSettingsHistory,
  useSaveFinancialSettings,
} from '@/hooks/useFinancialSettings';
import { FinancialSettingsHistory } from '@/components/settings/FinancialSettingsHistory';
import { todayLocalDateString } from '@/lib/formatters';
import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  admin_expenses_percent: z.coerce
    .number()
    .min(0, 'Valor mínimo é 0%')
    .max(100, 'Valor máximo é 100%'),
  taxes_percent: z.coerce
    .number()
    .min(0, 'Valor mínimo é 0%')
    .max(100, 'Valor máximo é 100%'),
  commission_percent: z.coerce
    .number()
    .min(0, 'Valor mínimo é 0%')
    .max(100, 'Valor máximo é 100%'),
  net_margin_percent: z.coerce
    .number()
    .min(0, 'Valor mínimo é 0%')
    .max(100, 'Valor máximo é 100%'),
  gross_margin_target_percent: z.coerce
    .number()
    .min(0, 'Valor mínimo é 0%')
    .max(100, 'Valor máximo é 100%'),
  // Data e não timestamp: percentual de markup não muda de manhã para a tarde (PUL-260).
  effective_from: z
    .string()
    .min(1, 'Informe a partir de quando vale')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida'),
});

type FormData = z.infer<typeof formSchema>;

/**
 * Financeiro (US-0069): percentuais do orçamento e a meta de projeto, com um "Salvar nova
 * versão" só, na barra, junto da data de vigência (ADR-0036), e só com alteração. O histórico de
 * versões abre a um clique, na lateral.
 */
/** Impostos: a alíquota vem de Financeiro › Impostos (US-0072); o Financeiro só mostra. */
const CAMPO_DE_IMPOSTOS: CampoPercentualFinanceiro = 'taxes_percent';

const PERCENTUAIS: { nome: CampoPercentualFinanceiro; rotulo: string }[] = [
  { nome: 'admin_expenses_percent', rotulo: 'Despesas administrativas' },
  { nome: 'taxes_percent', rotulo: 'Impostos' },
  { nome: 'commission_percent', rotulo: 'Comissão máxima' },
  { nome: 'net_margin_percent', rotulo: 'Margem líquida' },
];

export function FinancialSettingsForm({ children }: FinancialSettingsFormProps) {
  // O formulário abre com o que vale HOJE — é a configuração que a pessoa quer mudar.
  const { data: settings, isLoading } = useFinancialSettings();
  const { data: historico = [] } = useFinancialSettingsHistory();
  const saveMutation = useSaveFinancialSettings();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      admin_expenses_percent: 0,
      taxes_percent: 0,
      commission_percent: 0,
      net_margin_percent: 0,
      gross_margin_target_percent: 0,
      effective_from: todayLocalDateString(),
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        admin_expenses_percent: settings.admin_expenses_percent,
        taxes_percent: settings.taxes_percent,
        commission_percent: settings.commission_percent,
        net_margin_percent: settings.net_margin_percent ?? 0,
        gross_margin_target_percent: settings.gross_margin_target_percent ?? 0,
        // A vigência NÃO herda a da versão aberta: salvar é decidir uma política nova, e
        // repetir a data antiga sobrescreveria silenciosamente a versão que já valia.
        effective_from: todayLocalDateString(),
      });
    }
  }, [settings, form]);

  const onSubmit = (data: FormData) => {
    saveMutation.mutate({
      admin_expenses_percent: data.admin_expenses_percent,
      taxes_percent: data.taxes_percent,
      commission_percent: data.commission_percent,
      net_margin_percent: data.net_margin_percent,
      gross_margin_target_percent: data.gross_margin_target_percent,
      effective_from: data.effective_from,
    });
  };

  const valores = useWatch({ control: form.control });
  const soma = PERCENTUAIS.reduce((total, c) => total + (Number(valores[c.nome]) || 0), 0);
  const fator = soma < 100 ? (1 / (1 - soma / 100)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
  const salvar = form.handleSubmit(onSubmit);

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-lg" />
        <Skeleton className="h-56 rounded-lg" />
      </div>
    );
  }

  return (
    <Form {...form}>
      <BarraDeSalvar
        sujo={form.formState.isDirty}
        salvando={saveMutation.isPending}
        onSalvar={() => void salvar()}
        onDescartar={() => form.reset()}
        rotuloSalvar="Salvar nova versão"
        vigencia={
          <FormField
            control={form.control}
            name="effective_from"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2 space-y-0">
                <FormLabel className="whitespace-nowrap text-sm font-normal text-muted-foreground">Vale a partir de</FormLabel>
                <FormControl>
                  <Input type="date" className="h-8 w-40 font-mono" {...field} />
                </FormControl>
              </FormItem>
            )}
          />
        }
      />
      {historico.length > 0 && (
        <AcoesDaPagina>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm">
                <History className="h-4 w-4" />
                Versões ({historico.length})
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-3xl">
              <SheetHeader>
                <SheetTitle>Versões do financeiro</SheetTitle>
              </SheetHeader>
              <div className="mt-4">
                <FinancialSettingsHistory versoes={historico} />
              </div>
            </SheetContent>
          </Sheet>
        </AcoesDaPagina>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <CartaoDeConfiguracao
          titulo="Política de preço"
          comAcoesDaPagina
          extra={
            settings ? (
              <span className="text-xs text-muted-foreground">
                vigente desde <span className="font-mono">{formatarData(settings.effective_from)}</span>
              </span>
            ) : undefined
          }
          semRecuo
        >
          {PERCENTUAIS.map((c) => (
            <LinhaDoPercentual key={c.nome} control={form.control} nome={c.nome} rotulo={c.rotulo} somenteLeitura={c.nome === CAMPO_DE_IMPOSTOS} />
          ))}
          <ComposicaoDoPreco partes={partesDoPreco(valores)} fator={fator} />
        </CartaoDeConfiguracao>
        <div className="grid gap-4">
          <CartaoDeConfiguracao titulo="Meta de projeto" semRecuo>
            <LinhaDoPercentual control={form.control} nome="gross_margin_target_percent" rotulo="Margem bruta mínima por projeto" />
          </CartaoDeConfiguracao>
          {children}
        </div>
      </div>
    </Form>
  );
}

function LinhaDoPercentual(props: CampoPercentualDoFormProps) {
  const { control, nome, rotulo, somenteLeitura } = props;
  return (
    <FormField
      control={control}
      name={nome}
      render={({ field }) => (
        <FormItem className="flex min-h-[56px] items-center justify-between gap-4 space-y-0 border-t px-5 py-2 first:border-t-0">
          <FormLabel className="flex-1 text-sm font-normal text-muted-foreground">{rotulo}</FormLabel>
          {somenteLeitura ? (
            <span className="flex items-center gap-2">
              <span className="font-mono font-semibold tabular-nums">{percentualBr(Number(field.value))}</span>
              <Link to="/financeiro/impostos" className="text-xs font-medium text-primary hover:underline">
                de Impostos ›
              </Link>
            </span>
          ) : (
            <div className="grid justify-items-end gap-1">
              <FormControl>
                <div className="relative w-28">
                  <Input type="number" step="0.01" min="0" max="100" className="h-9 pr-7 text-right font-mono tabular-nums" {...field} />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                </div>
              </FormControl>
              <FormMessage />
            </div>
          )}
        </FormItem>
      )}
    />
  );
}

/** Do que o preço de venda é feito, em % do preço: custo e cada percentual da política. */
function ComposicaoDoPreco(props: ComposicaoDoPrecoProps) {
  const { partes, fator } = props;
  return (
    <div className="grid gap-3 border-t px-5 py-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted-foreground">Preço de venda</span>
        <span className="font-mono text-xl font-semibold tabular-nums">custo × {fator}</span>
      </div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-md" role="img" aria-label="Composição do preço de venda">
        {partes.map((p) => (
          <span key={p.rotulo} className="h-full first:rounded-l-md last:rounded-r-md" style={{ width: `${p.valor}%`, background: p.cor }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {partes.map((p) => (
          <span key={p.rotulo} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: p.cor }} />
            {p.rotulo}
            <span className="font-mono text-foreground">{percentualBr(p.valor)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
