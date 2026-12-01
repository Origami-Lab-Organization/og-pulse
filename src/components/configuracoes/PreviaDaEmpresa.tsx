import { Building2, Clock, MapPin, Pencil } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  CAMPOS_OBRIGATORIOS_DA_EMPRESA,
  camposQueFaltam,
  inicialDaEmpresa,
  linhasDoEndereco,
  nomeDeExibicao,
  rotuloDoFuso,
} from '@/lib/configuracoes/empresa';
import { cn } from '@/lib/utils';
import type { DadoDaPreviaProps, EnderecoDaPreviaProps, LogoDaEmpresaProps, PedacoDoEnderecoProps, PreviaDaEmpresaProps } from '@/types/empresa';

/**
 * Prévia da Empresa (US-0066, parte 2): como a conta aparece, ao lado do formulário. O quadrado do
 * logo é o botão que abre o envio; o que é obrigatório e está vazio vem marcado.
 */

export function LogoDaEmpresa(props: LogoDaEmpresaProps) {
  const { logoUrl, nome, onEditar } = props;
  const inicial = inicialDaEmpresa(nome);
  return (
    <button
      type="button"
      aria-label="Editar logo"
      onClick={onEditar}
      className={cn(
        'group relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-5xl font-bold',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        logoUrl ? 'border bg-card' : 'bg-primary text-primary-foreground',
      )}
    >
      {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-contain" /> : inicial || <Building2 aria-hidden className="h-12 w-12" />}
      <span
        aria-hidden
        className="absolute inset-0 flex items-center justify-center bg-foreground/60 text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        <Pencil className="h-6 w-6" />
      </span>
    </button>
  );
}

function Pedaco({ pedaco }: PedacoDoEnderecoProps) {
  if (!pedaco.falta) return <>{pedaco.texto}</>;
  return <span className="border-b border-dashed border-warning-emphasis text-warning-emphasis">{pedaco.texto}</span>;
}

function Endereco({ linhas }: EnderecoDaPreviaProps) {
  return (
    <span className="leading-relaxed">
      {linhas.map((linha, i) => (
        <span key={i} className={cn('block', i === linhas.length - 1 && 'font-mono')}>
          {linha.map((p, j) => (
            <Pedaco key={j} pedaco={p} />
          ))}
        </span>
      ))}
    </span>
  );
}

function DadoDaPrevia(props: DadoDaPreviaProps) {
  const { icone: Icone, rotulo, children } = props;
  return (
    <div className="border-b py-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icone aria-hidden className="h-3.5 w-3.5" />
        {rotulo}
      </dt>
      <dd className="mt-1.5 text-sm">{children}</dd>
    </div>
  );
}

export function PreviaDaEmpresa(props: PreviaDaEmpresaProps) {
  const { dados, onEditarLogo } = props;
  const nome = nomeDeExibicao(dados);
  const razaoAbaixo = dados.razao_social.trim() && dados.razao_social.trim() !== nome ? dados.razao_social : null;
  const total = CAMPOS_OBRIGATORIOS_DA_EMPRESA.length;
  const preenchidos = total - camposQueFaltam(dados).length;
  const cnpj = dados.cnpj.trim();
  return (
    <Card className="flex h-full min-w-0 flex-col p-6">
      <div className="flex min-w-0 flex-col items-center gap-3 pb-6 text-center">
        <LogoDaEmpresa logoUrl={dados.logo_url} nome={nome} onEditar={onEditarLogo} />
        <div className="min-w-0 max-w-full">
          <p className={cn('truncate text-lg font-semibold', !nome && 'text-muted-foreground')}>{nome || 'Sua empresa'}</p>
          {razaoAbaixo && <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{razaoAbaixo}</p>}
        </div>
      </div>

      <dl className="border-t">
        <DadoDaPrevia icone={Building2} rotulo="CNPJ">
          {cnpj ? <span className="font-mono">{cnpj}</span> : <Pedaco pedaco={{ texto: 'Falta o CNPJ', falta: true }} />}
        </DadoDaPrevia>
        <DadoDaPrevia icone={MapPin} rotulo="Endereço">
          <Endereco linhas={linhasDoEndereco(dados)} />
        </DadoDaPrevia>
        <DadoDaPrevia icone={Clock} rotulo="Fuso horário">
          {rotuloDoFuso(dados.fuso_horario)}
        </DadoDaPrevia>
      </dl>

      <div className="mt-auto pt-6">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-muted-foreground">Campos obrigatórios</span>
          <span className={cn('font-mono', preenchidos < total ? 'text-warning-emphasis' : 'text-success-emphasis')}>
            {preenchidos} de {total}
          </span>
        </div>
        <Progress value={(preenchidos / total) * 100} className="h-1.5" aria-label="Campos obrigatórios preenchidos" />
      </div>
    </Card>
  );
}
