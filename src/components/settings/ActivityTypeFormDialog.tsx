import { useEffect, useMemo, useState } from 'react';
import { useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';
import { useEmployees } from '@/hooks/useEmployees';
import { CostCenterSelect } from '@/components/costCenters/CostCenterSelect';
import { acoesDaAtividade, nomeDaPadrao, padraoComONome } from '@/lib/atividadesInternas';
import { QuemLanca } from '@/types/atividadeInterna';
import type { ActivityType, ActivityTypeFormDialogProps } from '@/types/atividadeInterna';
import type { EmployeeStatus } from '@/types/employee';

const PESSOA_ATIVA: EmployeeStatus = 'ativo';

/** Na da empresa, o nome não pode ser o de uma padrão do Pulse (o banco recusa o mesmo). */
function esquemaDaAtividade(renomeia: boolean) {
  const nome = z.string().min(1, 'Nome é obrigatório');
  return z.object({
    name: renomeia
      ? nome.refine((n) => !padraoComONome(n), (n) => ({ message: `${nomeDaPadrao(padraoComONome(n)!)} já é uma atividade padrão do Pulse.` }))
      : nome,
    description: z.string().optional(),
    cost_center_id: z.string().min(1, 'Selecione o centro de custo da atividade'),
    applies_to_all: z.nativeEnum(QuemLanca),
  });
}

type FormData = z.infer<ReturnType<typeof esquemaDaAtividade>>;

function valoresIniciais(at: ActivityType | null | undefined): FormData {
  return {
    name: at?.name ?? '',
    description: at?.description ?? '',
    cost_center_id: at?.cost_center_id ?? '',
    applies_to_all: at && !at.applies_to_all ? QuemLanca.ESPECIFICOS : QuemLanca.TODOS,
  };
}

function tituloDoDialogo(at: ActivityType | null | undefined, renomeia: boolean): string {
  if (!at) return 'Nova atividade';
  return renomeia ? 'Editar atividade' : at.name;
}

export function ActivityTypeFormDialog(props: ActivityTypeFormDialogProps) {
  const { open, onOpenChange, activityType, existingEmployeeIds = [], onSubmit, isSubmitting } = props;
  // Padrão do Pulse: nome e descrição fixos; mudam o centro e quem lança (US-0079).
  const renomeia = acoesDaAtividade(activityType ?? {}).renomear;
  const esquema = useMemo(() => esquemaDaAtividade(renomeia), [renomeia]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  const form = useForm<FormData>({ resolver: zodResolver(esquema), defaultValues: valoresIniciais(null) });
  const appliesToAll = form.watch('applies_to_all');

  useEffect(() => {
    if (!open) return;
    form.reset(valoresIniciais(activityType));
    setSelectedEmployeeIds(activityType ? existingEmployeeIds : []);
  }, [open, activityType, existingEmployeeIds, form]);

  const handleSubmit = (data: FormData) => {
    onSubmit({
      name: data.name,
      description: data.description,
      cost_center_id: data.cost_center_id,
      applies_to_all: data.applies_to_all === QuemLanca.TODOS,
      employee_ids: data.applies_to_all === QuemLanca.ESPECIFICOS ? selectedEmployeeIds : [],
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tituloDoDialogo(activityType, renomeia)}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            {renomeia && <CampoDoNome control={form.control} />}
            <FormField
              control={form.control}
              name="cost_center_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Centro de custo</FormLabel>
                  <CostCenterSelect value={field.value} onChange={field.onChange} />
                  <FormMessage />
                </FormItem>
              )}
            />
            {renomeia && <CampoDaDescricao control={form.control} />}
            <CampoDeQuemLanca control={form.control} />
            {appliesToAll === QuemLanca.ESPECIFICOS && (
              <EscolhaDePessoas selecionadas={selectedEmployeeIds} onChange={setSelectedEmployeeIds} />
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {rotuloDoSalvar(isSubmitting, Boolean(activityType))}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function rotuloDoSalvar(salvando: boolean, editando: boolean): string {
  if (salvando) return 'Salvando...';
  return editando ? 'Salvar' : 'Criar';
}

function CampoDoNome({ control }: { control: Control<FormData> }) {
  // harness-ok: campo interno do formulário; a única prop é o control do react-hook-form.
  return (
    <FormField
      control={control}
      name="name"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Nome*</FormLabel>
          <FormControl>
            <Input placeholder="Ex: Treinamento" {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function CampoDaDescricao({ control }: { control: Control<FormData> }) {
  // harness-ok: campo interno do formulário; a única prop é o control do react-hook-form.
  return (
    <FormField
      control={control}
      name="description"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Descrição</FormLabel>
          <FormControl>
            <Textarea placeholder="Descrição opcional..." rows={2} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function CampoDeQuemLanca({ control }: { control: Control<FormData> }) {
  // harness-ok: campo interno do formulário; a única prop é o control do react-hook-form.
  return (
    <FormField
      control={control}
      name="applies_to_all"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Quem lança</FormLabel>
          <FormControl>
            <RadioGroup value={field.value} onValueChange={field.onChange} className="space-y-1">
              <div className="flex items-center gap-2">
                <RadioGroupItem value={QuemLanca.TODOS} id="all" />
                <Label htmlFor="all">Todos os funcionários</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value={QuemLanca.ESPECIFICOS} id="specific" />
                <Label htmlFor="specific">Funcionários específicos</Label>
              </div>
            </RadioGroup>
          </FormControl>
        </FormItem>
      )}
    />
  );
}

function EscolhaDePessoas({ selecionadas, onChange }: { selecionadas: string[]; onChange: (ids: string[]) => void }) {
  // harness-ok: parte interna do formulário de atividade.
  const { data: employees = [] } = useEmployees();
  const [busca, setBusca] = useState('');
  const ativos = employees.filter((e) => e.status === PESSOA_ATIVA);
  const filtrados = ativos.filter((e) => e.nome.toLowerCase().includes(busca.toLowerCase()));
  const alternar = (id: string) => onChange(selecionadas.includes(id) ? selecionadas.filter((e) => e !== id) : [...selecionadas, id]);

  return (
    <div className="space-y-2">
      <Input placeholder="Buscar funcionário..." value={busca} onChange={(e) => setBusca(e.target.value)} className="h-8 text-sm" />
      {selecionadas.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {ativos.filter((e) => selecionadas.includes(e.id)).map((emp) => (
            <Badge key={emp.id} variant="secondary" className="gap-1 pr-1">
              {emp.nome}
              <button type="button" onClick={() => alternar(emp.id)} aria-label={`Tirar ${emp.nome}`}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="max-h-40 overflow-y-auto border rounded-md divide-y">
        {filtrados.length === 0 && <p className="text-sm text-muted-foreground p-3">Nenhum funcionário encontrado.</p>}
        {filtrados.map((emp) => (
          <label key={emp.id} className="flex items-center gap-2 px-3 py-2 hover:bg-muted/50 cursor-pointer text-sm">
            <input type="checkbox" checked={selecionadas.includes(emp.id)} onChange={() => alternar(emp.id)} className="rounded" />
            {emp.nome}
            {emp.cargo && <span className="text-xs text-muted-foreground ml-auto">{emp.cargo}</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
