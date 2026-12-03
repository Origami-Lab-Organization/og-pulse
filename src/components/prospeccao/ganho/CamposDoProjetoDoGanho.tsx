import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { mensagemParaUsuario } from '@/lib/errors/userMessage';
import { formatCurrency } from '@/lib/formatters';
import { formatCNPJ } from '@/lib/masks';
import { cnpjInvalido } from '@/lib/prospecting/ganhoComProjeto';
import type {
  DatasDaParcela,
  PropsDasParcelasDoGanho,
  PropsDoCnpjDoGanho,
  PropsDoSeletorDeGp,
  PropsDosCamposDoProjeto,
} from '@/types/ganhoComProjeto';

/**
 * O projeto no diálogo do Ganho (US-0093): o GP, as parcelas do orçamento (valor fixo, datas de
 * emissão da NF e de vencimento editáveis) e o CNPJ de faturamento.
 */
export function CamposDoProjetoDoGanho({ projeto }: PropsDosCamposDoProjeto) {
  const { decisoes, mudar, parcelas, gestores, carregando, erro } = projeto;
  if (carregando) return <Skeleton className="h-32 w-full" />;
  if (erro) return <p role="alert" className="text-sm text-destructive">{mensagemParaUsuario(erro)}</p>;
  return (
    <div className="space-y-4">
      <SeletorDeGp gestores={gestores} valor={decisoes.gpId} onMudar={(gpId) => mudar({ gpId })} />
      <ParcelasDoGanho parcelas={parcelas} datas={decisoes.datas} onMudar={(datas) => mudar({ datas })} />
      <CnpjDoGanho
        cnpj={decisoes.cnpj}
        confirmado={decisoes.cnpjConfirmado}
        onMudar={(cnpj, cnpjConfirmado) => mudar({ cnpj, cnpjConfirmado })}
      />
    </div>
  );
}

function SeletorDeGp({ gestores, valor, onMudar }: PropsDoSeletorDeGp) {
  return (
    <div className="space-y-2">
      <Label htmlFor="ganho-gp">GP do projeto</Label>
      <Select value={valor ?? ''} onValueChange={onMudar} disabled={gestores.length === 0}>
        <SelectTrigger id="ganho-gp">
          <SelectValue placeholder={gestores.length === 0 ? 'Ninguém gere projetos' : 'Escolha'} />
        </SelectTrigger>
        <SelectContent>
          {gestores.map((g) => (
            <SelectItem key={g.id} value={g.id}>
              {g.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function trocarData(datas: DatasDaParcela[], indice: number, campo: keyof DatasDaParcela, valor: string) {
  return datas.map((d, i) => (i === indice ? { ...d, [campo]: valor } : d));
}

function ParcelasDoGanho({ parcelas, datas, onMudar }: PropsDasParcelasDoGanho) {
  if (parcelas.length === 0) return null;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Parcela</TableHead>
          <TableHead className="text-right">Valor</TableHead>
          <TableHead>Emissão da NF</TableHead>
          <TableHead>Vencimento</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {parcelas.map((p, i) => (
          <TableRow key={p.numero}>
            <TableCell>{p.numero}</TableCell>
            <TableCell className="text-right tabular-nums">{formatCurrency(p.valor)}</TableCell>
            <TableCell>
              <Input
                type="date"
                aria-label={`Emissão da NF da parcela ${p.numero}`}
                value={datas[i]?.emissao ?? ''}
                max={datas[i]?.vencimento || undefined}
                onChange={(e) => onMudar(trocarData(datas, i, 'emissao', e.target.value))}
              />
            </TableCell>
            <TableCell>
              <Input
                type="date"
                aria-label={`Vencimento da parcela ${p.numero}`}
                value={datas[i]?.vencimento ?? ''}
                min={datas[i]?.emissao || undefined}
                onChange={(e) => onMudar(trocarData(datas, i, 'vencimento', e.target.value))}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function CnpjDoGanho({ cnpj, confirmado, onMudar }: PropsDoCnpjDoGanho) {
  const invalido = cnpjInvalido(cnpj);
  return (
    <div className="space-y-2">
      <Label htmlFor="ganho-cnpj">CNPJ de faturamento</Label>
      <Input
        id="ganho-cnpj"
        inputMode="numeric"
        value={formatCNPJ(cnpj)}
        aria-invalid={invalido}
        aria-describedby={invalido ? 'ganho-cnpj-erro' : undefined}
        onChange={(e) => onMudar(e.target.value.replace(/\D/g, '').slice(0, 14), confirmado)}
      />
      {invalido && (
        <p id="ganho-cnpj-erro" role="alert" className="text-xs text-destructive">
          CNPJ inválido
        </p>
      )}
      <div className="flex items-center gap-2">
        <Checkbox
          id="ganho-cnpj-confirmado"
          checked={confirmado}
          onCheckedChange={(v) => onMudar(cnpj, v === true)}
        />
        <Label htmlFor="ganho-cnpj-confirmado" className="font-normal">
          Confirmado com o cliente
        </Label>
      </div>
    </div>
  );
}
