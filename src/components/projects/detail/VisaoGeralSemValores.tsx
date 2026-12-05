import { useMemo } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { VisaoGeralSemValoresProps } from '@/types/acessoAoProjeto';
import { alertasSemValores } from '@/lib/portfolioBoard';
import { pendenciasDeEncerramento } from '@/lib/encerramento';
import { useSituacaoDoEncerramento } from '@/hooks/useEncerramento';
import { EncerramentoNaVisaoGeral } from './encerramento/EncerramentoNaVisaoGeral';
import { ExtensoesDoProjeto } from './extensao/ExtensoesDoProjeto';
import { ProjectPendingPanel } from './ProjectPendingPanel';
import { ProjectTeamThisMonth } from './ProjectTeamThisMonth';

/**
 * Visão Geral da tela completa para quem não tem `financeiro:ler` (US-0087): o encerramento
 * (US-0043), a descrição, as pendências que não mostram valor e a equipe do mês. Nenhum hook do
 * financeiro roda aqui — o banco não entregaria nada mesmo.
 */
export function VisaoGeralSemValores({ project, onNavigateToTab, podeGerir }: VisaoGeralSemValoresProps) {
  const { portfolioDaLinha, prazoDaRenovacao, encerramento } = useSituacaoDoEncerramento(project);
  const alerts = useMemo(() => {
    const hoje = format(new Date(), 'yyyy-MM-dd');
    const linha = { portfolio: portfolioDaLinha, prazoDaRenovacao };
    return [...alertasSemValores(project, hoje), ...pendenciasDeEncerramento(project, linha, encerramento, hoje)];
  }, [project, portfolioDaLinha, prazoDaRenovacao, encerramento]);

  return (
    <div className="space-y-4">
      <EncerramentoNaVisaoGeral
        project={project}
        podeGerir={podeGerir}
        onAbrirObjetivos={onNavigateToTab ? () => onNavigateToTab('okrs') : undefined}
      />
      <ExtensoesDoProjeto projectId={project.id} />
      <div className="grid gap-4 md:grid-cols-2">
        {project.description && (
          <Card>
            <CardHeader className="p-5 pb-3">
              <CardTitle className="text-sm font-semibold">Descrição</CardTitle>
            </CardHeader>
            <CardContent className="p-5 pt-0">
              <p className="text-sm text-foreground">{project.description}</p>
            </CardContent>
          </Card>
        )}
        <ProjectPendingPanel alerts={alerts} />
      </div>
      <ProjectTeamThisMonth project={project} onOpenTeam={onNavigateToTab ? () => onNavigateToTab('team') : undefined} />
    </div>
  );
}
