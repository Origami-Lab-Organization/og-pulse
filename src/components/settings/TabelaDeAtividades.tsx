import { Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { acoesDaAtividade } from '@/lib/atividadesInternas';
import type { ActivityType, LinhaDaAtividadeProps, TabelaDeAtividadesProps } from '@/types/atividadeInterna';

const COLUNAS = 5;

function quemLanca(atividade: ActivityType): string {
  if (atividade.applies_to_all) return 'Todos';
  const n = atividade.employee_count ?? 0;
  return `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
}

/**
 * Uma lista de atividades (US-0079): a das padrão do Pulse e a da empresa usam a mesma tabela; a
 * linha mostra só as ações que a atividade permite (`acoesDaAtividade`).
 */
export function TabelaDeAtividades(props: TabelaDeAtividadesProps) {
  const { atividades, carregando, vazio, ...acoes } = props;
  if (carregando) {
    return (
      <div className="space-y-2 p-4">
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
      </div>
    );
  }
  return (
    // Largura fixa por coluna: as duas tabelas (padrão e da empresa) ficam alinhadas uma sob a outra.
    <Table className="min-w-[640px] table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>Atividade</TableHead>
          {/* O centro de custo aparece na linha: é por ele que a hora é lida (PUL-219). */}
          <TableHead className="w-[30%]">Centro de custo</TableHead>
          <TableHead className="w-32">Quem lança</TableHead>
          <TableHead className="w-20">Ativa</TableHead>
          <TableHead className="w-24" aria-label="Ações" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {atividades.length === 0 && <LinhaVazia colunas={COLUNAS} texto={vazio} />}
        {atividades.map((at) => <LinhaDaAtividade key={at.id} atividade={at} {...acoes} />)}
      </TableBody>
    </Table>
  );
}

function LinhaDaAtividade(props: LinhaDaAtividadeProps) {
  const { atividade: at, onEditar, onExcluir, onLigar } = props;
  const pode = acoesDaAtividade(at);
  return (
    <TableRow>
      <TableCell>
        <p className={at.is_active ? 'truncate font-medium' : 'truncate font-medium text-muted-foreground'}>{at.name}</p>
        {at.description && <p className="truncate text-xs text-muted-foreground">{at.description}</p>}
      </TableCell>
      <TableCell className={at.cost_center_name ? 'truncate' : 'truncate text-muted-foreground'}>
        {at.cost_center_name ?? 'Sem centro de custo'}
      </TableCell>
      <TableCell>
        <Badge variant={at.applies_to_all ? 'secondary' : 'outline'} className="font-medium">
          {quemLanca(at)}
        </Badge>
      </TableCell>
      <TableCell>
        <Switch checked={at.is_active} onCheckedChange={(ativa) => onLigar(at, ativa)} aria-label={`${at.name} ativa`} />
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEditar(at)} aria-label={`Editar ${at.name}`}>
            <Pencil className="h-4 w-4" />
          </Button>
          {pode.excluir && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onExcluir(at)} aria-label={`Excluir ${at.name}`}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
