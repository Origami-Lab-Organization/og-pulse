import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { VisaoGeralSemValoresProps } from '@/types/acessoAoProjeto';
import { ProjectTeamThisMonth } from './ProjectTeamThisMonth';

/**
 * Visão Geral da tela completa para quem não tem `financeiro:ler` (US-0087): a descrição e a equipe
 * do mês. Nenhum hook do financeiro roda aqui — o banco não entregaria nada mesmo.
 */
export function VisaoGeralSemValores({ project, onNavigateToTab }: VisaoGeralSemValoresProps) {
  return (
    <div className="space-y-4">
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
      <ProjectTeamThisMonth project={project} onOpenTeam={onNavigateToTab ? () => onNavigateToTab('team') : undefined} />
    </div>
  );
}
