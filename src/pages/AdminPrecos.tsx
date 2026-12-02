/**
 * Tabela de preços (US-0069): uma grade papel × senioridade, com o valor por hora editável na
 * própria célula. Salvar e Descartar aparecem na barra só com alteração.
 *
 * O banco continua com uma linha por papel × senioridade (`role_rates`). Criar papel continua no
 * diálogo (várias senioridades de uma vez); mudar estado e excluir valem para o papel inteiro.
 */
import { useMemo, useState } from 'react';
import { MoreHorizontal, Plus, Search } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { RoleRateFormDialog } from '@/components/pricing/RoleRateFormDialog';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import {
  useRoleRates,
  useCreateRoleRate,
  useUpdateRoleRate,
  useDeleteRoleRate,
  useSetRoleRateStatus,
  useCreateMultipleRoleRates,
} from '@/hooks/useRoleRates';
import { CreateRoleRateInput, RoleRateStatus } from '@/types/roleRate';
import type { LinhaDaGradeDePrecos } from '@/types/configuracaoTelas';
import { formatarValorHora, lerValorHora, montarGradeDePrecos, SENIORIDADES } from '@/lib/configuracoes/gradeDePrecos';

const ESTADOS = [
  { valor: RoleRateStatus.ACTIVE, rotulo: 'Ativos' },
  { valor: RoleRateStatus.INACTIVE, rotulo: 'Inativos' },
  { valor: RoleRateStatus.ARCHIVED, rotulo: 'Arquivados' },
];

function idsDoPapel(linha: LinhaDaGradeDePrecos): string[] {
  return Object.values(linha.celulas).flatMap((c) => (c ? [c.id] : []));
}

export default function AdminPrecos() {
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState<RoleRateStatus>(RoleRateStatus.ACTIVE);
  const [edicoes, setEdicoes] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<LinhaDaGradeDePrecos | null>(null);

  const { data: roleRates = [], isLoading } = useRoleRates();
  const createMutation = useCreateRoleRate();
  const createMultipleMutation = useCreateMultipleRoleRates();
  const updateMutation = useUpdateRoleRate();
  const deleteMutation = useDeleteRoleRate();
  const setStatusMutation = useSetRoleRateStatus();

  const linhas = useMemo(() => montarGradeDePrecos(roleRates, estado, busca), [roleRates, estado, busca]);
  const porId = useMemo(() => new Map(roleRates.map((r) => [r.id, r])), [roleRates]);

  const alteradas = Object.entries(edicoes).filter(([id, texto]) => {
    const valor = lerValorHora(texto);
    return valor !== null && valor !== porId.get(id)?.hourly_rate;
  });

  const salvar = async () => {
    setSalvando(true);
    const resultados = await Promise.allSettled(
      alteradas.map(([id, texto]) => updateMutation.mutateAsync({ id, input: { hourlyRate: lerValorHora(texto) as number } })),
    );
    // O que falhou continua editado na tela; o que gravou sai da lista de alterações.
    const falharam = new Set(alteradas.filter((_, i) => resultados[i].status === 'rejected').map(([id]) => id)); // harness-ok: estado do Promise.allSettled, não do domínio
    setEdicoes((atual) => Object.fromEntries(Object.entries(atual).filter(([id]) => falharam.has(id))));
    setSalvando(false);
  };

  const mudarEstado = (linha: LinhaDaGradeDePrecos, status: RoleRateStatus) =>
    idsDoPapel(linha).forEach((id) => setStatusMutation.mutate({ id, status }));

  const excluir = async () => {
    if (!paraExcluir) return;
    await Promise.allSettled(idsDoPapel(paraExcluir).map((id) => deleteMutation.mutateAsync(id)));
    setParaExcluir(null);
  };

  const handleFormSubmit = (data: CreateRoleRateInput) =>
    createMutation.mutate(data, { onSuccess: () => setFormOpen(false) });
  const handleFormSubmitMultiple = (data: CreateRoleRateInput[]) =>
    createMultipleMutation.mutate(data, { onSuccess: () => setFormOpen(false) });

  return (
    <AppLayout title="Tabela de preços">
      <AcoesDaPagina>
        <ControleSegmentado valor={estado} opcoes={ESTADOS} onChange={(v) => setEstado(v as RoleRateStatus)} rotuloAcessivel="Estado dos papéis" />
      </AcoesDaPagina>
      <BotaoNovo rotulo="Novo papel" onClick={() => setFormOpen(true)} />
      <BarraDeSalvar
        sujo={alteradas.length > 0}
        salvando={salvando}
        onSalvar={() => void salvar()}
        onDescartar={() => setEdicoes({})}
      />

      <CartaoDeConfiguracao
        titulo="Valor por hora"
        semRecuo
        extra={
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar papel" aria-label="Buscar papel" className="h-8 pl-8" />
          </div>
        }
      >
        {isLoading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-48">Papel</TableHead>
                  {SENIORIDADES.map((s) => (
                    <TableHead key={s.value} className="w-36 text-right">{s.label}</TableHead>
                  ))}
                  <TableHead className="w-12" aria-label="Ações" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.length === 0 && <LinhaVazia colunas={SENIORIDADES.length + 2} texto="Nenhum papel" />}
                {linhas.map((linha) => (
                  <TableRow key={linha.papel}>
                    <TableCell className="font-medium">{linha.papel}</TableCell>
                    {SENIORIDADES.map((s) => {
                      const rate = linha.celulas[s.value];
                      if (!rate) {
                        return (
                          <TableCell key={s.value}>
                            <Button variant="ghost" size="sm" className="group h-8 w-full justify-end font-mono text-muted-foreground" onClick={() => setFormOpen(true)} aria-label={`Acrescentar ${s.label} em ${linha.papel}`}>
                              <span aria-hidden className="group-hover:hidden group-focus-visible:hidden">—</span>
                              <Plus aria-hidden className="hidden h-3.5 w-3.5 group-hover:block group-focus-visible:block" />
                            </Button>
                          </TableCell>
                        );
                      }
                      return (
                        <TableCell key={s.value}>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>
                            <Input
                              value={edicoes[rate.id] ?? formatarValorHora(rate.hourly_rate)}
                              onChange={(e) => setEdicoes((atual) => ({ ...atual, [rate.id]: e.target.value }))}
                              inputMode="decimal"
                              aria-label={`${linha.papel} ${s.label} valor por hora`}
                              className="h-8 pl-8 text-right font-mono tabular-nums"
                            />
                          </div>
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Ações de ${linha.papel}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {ESTADOS.filter((e) => e.valor !== estado).map((e) => (
                            <DropdownMenuItem key={e.valor} onClick={() => mudarEstado(linha, e.valor)}>
                              Mover para {e.rotulo.toLowerCase()}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setParaExcluir(linha)}>
                            Excluir papel
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CartaoDeConfiguracao>

      <RoleRateFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        roleRate={null}
        onSubmit={handleFormSubmit}
        onSubmitMultiple={handleFormSubmitMultiple}
        isSubmitting={createMutation.isPending || createMultipleMutation.isPending}
      />

      <AlertDialog open={!!paraExcluir} onOpenChange={(aberto) => !aberto && setParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {paraExcluir?.papel} e todas as senioridades?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void excluir()} disabled={deleteMutation.isPending}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
