import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCriarProjetoDoGanho } from '@/hooks/useGanhoComProjeto';
import { useProjetoDoGanho } from '@/hooks/useProjetoDoGanho';
import { opportunityName } from '@/types/prospect';
import type { PropsDoProjetoDoGanhoDialog } from '@/types/ganhoComProjeto';
import { CamposDoProjetoDoGanho } from './CamposDoProjetoDoGanho';

/**
 * O projeto do Ganho que ficou sem projeto, com o orçamento já Aceito (US-0093): os mesmos campos
 * do Ganho — GP, datas das parcelas e CNPJ — e a mesma função do banco (`criar_projeto_do_ganho`).
 */
export function ProjetoDoGanhoDialog(props: PropsDoProjetoDoGanhoDialog) {
  const { prospect, budgetId, open, onOpenChange } = props;
  const projeto = useProjetoDoGanho(open, budgetId, prospect?.company?.cnpj);
  const criar = useCriarProjetoDoGanho();
  if (!prospect) return null;

  const salvar = () =>
    criar.mutate({ prospectId: prospect.id, ...projeto.decisoes }, { onSuccess: () => onOpenChange(false) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Criar projeto</DialogTitle>
          <DialogDescription>{opportunityName(prospect)}</DialogDescription>
        </DialogHeader>
        <CamposDoProjetoDoGanho projeto={projeto} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={criar.isPending}>
            Cancelar
          </Button>
          <Button onClick={salvar} carregando={criar.isPending} disabled={!projeto.pronto}>
            Criar projeto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
