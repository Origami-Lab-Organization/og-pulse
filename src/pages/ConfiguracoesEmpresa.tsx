import { useEffect, useRef, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { LogoDaEmpresaDialog } from '@/components/configuracoes/LogoDaEmpresaDialog';
import { PreviaDaEmpresa } from '@/components/configuracoes/PreviaDaEmpresa';
import { CnpjLookupField } from '@/components/prospeccao/CnpjLookupField';
import { useEmpresa, useSalvarEmpresa } from '@/hooks/useEmpresa';
import {
  CAMPOS_OBRIGATORIOS_DA_EMPRESA,
  EMPRESA_VAZIA,
  FUSOS,
  UFS,
  camposQueFaltam,
  empresaDaReceita,
  mesmosDados,
  nomeDeExibicao,
} from '@/lib/configuracoes/empresa';
import { formatCEP } from '@/lib/masks';
import { cn } from '@/lib/utils';
import type { CampoDaEmpresa, CampoDeTextoDaEmpresaProps, DadosDaEmpresa, FusoHorario } from '@/types/empresa';

/**
 * Empresa (US-0066, parte 2): a prévia da conta à esquerda e o formulário à direita. Buscar pelo
 * CNPJ preenche razão social, nome fantasia e endereço; o admin revisa e salva. O logo se troca
 * pelo quadrado da prévia. O item "Empresa" da Visão geral só fica pronto com os obrigatórios salvos.
 */

const AVISO = 'border-warning-emphasis bg-warning-subtle/40';

function CampoDeTexto(props: CampoDeTextoDaEmpresaProps) {
  const { campo, rotulo, dados, onChange, obrigatorio, className, inputMode, formatar, falta } = props;
  const id = `empresa-${campo}`;
  return (
    <div className={cn('grid min-w-0 gap-1.5', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      <Input
        id={id}
        value={dados[campo]}
        inputMode={inputMode}
        aria-required={obrigatorio}
        aria-invalid={falta || undefined}
        className={cn(falta && AVISO)}
        onChange={(e) => onChange(campo, formatar ? formatar(e.target.value) : e.target.value)}
      />
    </div>
  );
}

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
  const alterar = (campo: CampoDaEmpresa, valor: string) => setDados((atual) => ({ ...atual, [campo]: valor }));
  // Formulário em branco não acende aviso; começado, o obrigatório vazio fica marcado.
  const faltando = camposQueFaltam(dados);
  const comecado = faltando.length < CAMPOS_OBRIGATORIOS_DA_EMPRESA.length;
  const falta = (campo: CampoDaEmpresa) => comecado && faltando.includes(campo);
  const comum = { dados, onChange: alterar, obrigatorio: true };
  const campo = (c: CampoDaEmpresa) => ({ ...comum, campo: c, falta: falta(c) });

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
            <div className="grid gap-1.5">
              <Label htmlFor="empresa-cnpj" className="text-xs text-muted-foreground">
                CNPJ
              </Label>
              <div className="flex flex-wrap items-start gap-3">
                <CnpjLookupField
                  id="empresa-cnpj"
                  value={dados.cnpj}
                  className={cn('w-[200px] font-mono', falta('cnpj') && AVISO)}
                  onChange={(valor) => alterar('cnpj', valor)}
                  onFound={(receita) => {
                    setDados((atual) => empresaDaReceita(atual, receita));
                    setDaReceita(true);
                  }}
                />
                {daReceita && (
                  <span className="mt-2 rounded-full bg-success-subtle px-2 py-0.5 text-xs font-semibold text-success-emphasis">
                    Dados da Receita
                  </span>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoDeTexto rotulo="Razão social" {...campo('razao_social')} />
              <CampoDeTexto rotulo="Nome fantasia" {...campo('nome_fantasia')} />
            </div>

            <section aria-labelledby="empresa-endereco" className="border-t pt-5">
              <h2 id="empresa-endereco" className="mb-3.5 text-sm font-semibold">
                Endereço
              </h2>
              <div className="grid grid-cols-6 gap-4">
                <CampoDeTexto rotulo="CEP" inputMode="numeric" formatar={formatCEP} className="col-span-3 sm:col-span-2" {...campo('cep')} />
                <CampoDeTexto rotulo="Logradouro" className="col-span-6 sm:col-span-3" {...campo('logradouro')} />
                <CampoDeTexto rotulo="Número" className="col-span-3 sm:col-span-1" {...campo('numero')} />
                <CampoDeTexto rotulo="Complemento" className="col-span-3 sm:col-span-2" {...campo('complemento')} obrigatorio={false} falta={false} />
                <CampoDeTexto rotulo="Bairro" className="col-span-3 sm:col-span-2" {...campo('bairro')} />
                <CampoDeTexto rotulo="Cidade" className="col-span-4 sm:col-span-1" {...campo('cidade')} />
                <div className="col-span-2 grid min-w-0 gap-1.5 sm:col-span-1">
                  <Label htmlFor="empresa-uf" className="text-xs text-muted-foreground">
                    UF
                  </Label>
                  <Select value={dados.uf || undefined} onValueChange={(v) => alterar('uf', v)}>
                    <SelectTrigger id="empresa-uf" aria-required className={cn(falta('uf') && AVISO)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UFS.map((uf) => (
                        <SelectItem key={uf} value={uf}>
                          {uf}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </section>

            <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="empresa-fuso" className="text-xs text-muted-foreground">
                  Fuso horário
                </Label>
                <Select value={dados.fuso_horario} onValueChange={(v) => setDados((a) => ({ ...a, fuso_horario: v as FusoHorario }))}>
                  <SelectTrigger id="empresa-fuso">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FUSOS.map((f) => (
                      <SelectItem key={f.valor} value={f.valor}>
                        {f.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Card>
        </div>
      )}
      <LogoDaEmpresaDialog open={editandoLogo} onOpenChange={setEditandoLogo} logoUrl={dados.logo_url} nome={nomeDeExibicao(dados)} />
    </AppLayout>
  );
}
