import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/formatters';
import { papelNaEquipe, proximosMarcos } from '@/lib/visaoDoMembro';
import { rotuloDaSituacao } from '@/lib/situacaoDoProjeto';
import type { VisaoGeralDoMembroProps } from '@/types/visaoDoMembro';

function horas(valor: number): string {
  return `${Number.isInteger(valor) ? valor : valor.toFixed(1).replace('.', ',')} h`;
}

function fimDoProjeto(project: VisaoGeralDoMembroProps['project']): string {
  if (project.is_continuous) return 'contínuo';
  return project.end_date ? `termina em ${formatDate(project.end_date)}` : 'sem data de fim';
}

function OProjeto(props: Pick<VisaoGeralDoMembroProps, 'project' | 'dados'>) {
  const { project, dados } = props;
  // A situação (US-0095): a fase do quadro, ou Cancelado quando há a marca.
  const fase = rotuloDaSituacao(project, format(new Date(), 'yyyy-MM-dd'));
  const marcos = proximosMarcos(dados.marcos, new Date());
  return (
    <Card>
      <CardHeader className="p-5 pb-3">
        <CardTitle className="text-sm font-semibold">O projeto</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-5 pt-0">
        {project.description && <p className="text-sm text-foreground">{project.description}</p>}
        <p className="text-sm text-muted-foreground">
          Situação: <span className="font-medium text-foreground">{fase}</span> · {fimDoProjeto(project)}
        </p>
        <div>
          <p className="ol-label mb-1.5 text-muted-foreground">Próximos marcos</p>
          {marcos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum marco em aberto</p>
          ) : (
            <ul aria-label="Próximos marcos" className="space-y-1 text-sm">
              {marcos.map((marco) => (
                <li key={`${marco.data}-${marco.titulo}`} className="flex gap-2">
                  <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                    {formatDate(marco.data).slice(0, 5)}
                  </span>
                  <span className="text-foreground">{marco.titulo}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Numero(props: { rotulo: string; valor: number }) {
  const { rotulo, valor } = props;
  return (
    <div>
      <p className="ol-label mb-1 text-muted-foreground">{rotulo}</p>
      <p className="font-mono text-[1.375rem] font-semibold leading-none tabular-nums text-foreground">{horas(valor)}</p>
    </div>
  );
}

function MinhasHorasEEquipe(props: Omit<VisaoGeralDoMembroProps, 'project'>) {
  const { dados, employeeId, mesDeReferencia } = props;
  const mes = format(mesDeReferencia, 'MMM/yy', { locale: ptBR });
  const mesComMaiuscula = mes.charAt(0).toUpperCase() + mes.slice(1);
  return (
    <Card>
      <CardHeader className="p-5 pb-3">
        <CardTitle className="text-sm font-semibold">Minhas horas no projeto</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 p-5 pt-0">
        <div className="grid grid-cols-2 gap-4">
          <Numero rotulo={`${mesComMaiuscula} planejado`} valor={dados.minhasHoras.planejadoNoMes} />
          <Numero rotulo={`${mesComMaiuscula} lançado`} valor={dados.minhasHoras.lancadoNoMes} />
        </div>
        <div>
          <p className="ol-label mb-1.5 text-muted-foreground">Equipe</p>
          <ul aria-label="Equipe do projeto" className="space-y-1 text-sm">
            {dados.equipe.map((pessoa) => (
              <li key={pessoa.employeeId} className="text-foreground">
                {pessoa.nome} <span className="text-muted-foreground">· {papelNaEquipe(pessoa)}</span>
                {pessoa.employeeId === employeeId && <span className="text-muted-foreground"> (você)</span>}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Visão Geral do membro (US-0086, protótipo "Visão do membro"): o projeto e os próximos marcos, as
 * horas dele no mês e a equipe com o papel de cada um. Nenhuma hora de colega, nenhum custo.
 */
export function VisaoGeralDoMembro(props: VisaoGeralDoMembroProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <OProjeto project={props.project} dados={props.dados} />
      <MinhasHorasEEquipe dados={props.dados} employeeId={props.employeeId} mesDeReferencia={props.mesDeReferencia} />
    </div>
  );
}
