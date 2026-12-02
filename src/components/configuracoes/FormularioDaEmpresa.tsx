import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CnpjLookupField } from '@/components/prospeccao/CnpjLookupField';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
import { CAMPOS_OBRIGATORIOS_DA_EMPRESA, FUSOS, UFS, camposQueFaltam, empresaDaReceita } from '@/lib/configuracoes/empresa';
import { formatCEP } from '@/lib/masks';
import { cn } from '@/lib/utils';
import type { CampoDaEmpresa, CampoDeTextoDaEmpresaProps, FormularioDaEmpresaProps, FusoHorario } from '@/types/empresa';

/**
 * Os dados da empresa (US-0066): CNPJ com a busca na Receita, razão social, nome fantasia, endereço
 * e fuso. Usado na tela Empresa e no passo Empresa da configuração inicial (US-0067).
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

export function FormularioDaEmpresa(props: FormularioDaEmpresaProps) {
  const { dados, setDados, daReceita, setDaReceita } = props;
  const alterar = (campo: CampoDaEmpresa, valor: string) => setDados((atual) => ({ ...atual, [campo]: valor }));
  // Formulário em branco não acende aviso; começado, o obrigatório vazio fica marcado.
  const faltando = camposQueFaltam(dados);
  const comecado = faltando.length < CAMPOS_OBRIGATORIOS_DA_EMPRESA.length;
  const falta = (campo: CampoDaEmpresa) => comecado && faltando.includes(campo);
  const comum = { dados, onChange: alterar, obrigatorio: true };
  const campo = (c: CampoDaEmpresa) => ({ ...comum, campo: c, falta: falta(c) });

  return (
    <>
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
                {/* A linha do CNPJ abre o formulário: Salvar e Descartar à direita dela (02/12/2026). */}
                <EncaixeDasAcoes className="ml-auto" />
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
    </>
  );
}
