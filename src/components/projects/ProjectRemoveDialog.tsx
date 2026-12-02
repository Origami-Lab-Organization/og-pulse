import { useState, useEffect } from 'react';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { projectService } from '@/services/projectService';

interface ProjectRemoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  /** Pode devolver a promessa da exclusão: a confirmação fica aberta e carregando até ela terminar. */
  onDelete: () => void | Promise<unknown>;
  onArchive: (reason: string, notes: string) => void;
  isProcessing?: boolean;
}

export function ProjectRemoveDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  onDelete,
  isProcessing,
}: ProjectRemoveDialogProps) {
  const [checking, setChecking] = useState(true);
  const [hasActivity, setHasActivity] = useState(false);
  const [justification, setJustification] = useState('');

  useEffect(() => {
    if (open && projectId) {
      setChecking(true);
      setJustification('');
      projectService.hasActivity(projectId).then((result) => {
        setHasActivity(result);
        setChecking(false);
      }).catch(() => {
        setHasActivity(true);
        setChecking(false);
      });
    }
  }, [open, projectId]);

  const canDelete = !hasActivity || justification.trim().length >= 10;

  // A confirmação única do sistema (padrão de botões, 02/12/2026): pergunta, perda em uma frase e
  // o verbo em vermelho. Com atividade no projeto, a justificativa continua obrigatória.
  return (
    <ConfirmarAcao
      aberto={open}
      onAbertoChange={onOpenChange}
      titulo={`Excluir “${projectName}”?`}
      descricao="Todos os dados associados serão perdidos, incluindo: time alocado, parcelas, timesheets, orçamento, fornecedores, materiais, comissões e o lead comercial vinculado. Esta ação é irreversível e não pode ser desfeita."
      rotuloConfirmar="Excluir Definitivamente"
      onConfirmar={onDelete}
      carregando={isProcessing}
      confirmarDesativado={checking || !canDelete}
    >
      {checking ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : (
        hasActivity && (
          <div className="space-y-1.5">
            <Label htmlFor="delete-justification">
              Justificativa para exclusão *{' '}
              <span className="text-muted-foreground font-normal">(mín. 10 caracteres)</span>
            </Label>
            <Textarea
              id="delete-justification"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Descreva o motivo da exclusão deste projeto..."
              rows={4}
            />
            <p className="text-xs text-muted-foreground">
              {justification.trim().length}/10 caracteres mínimos
            </p>
          </div>
        )
      )}
    </ConfirmarAcao>
  );
}
