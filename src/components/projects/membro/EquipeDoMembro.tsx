import { Users } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { initialsOf } from '@/lib/meetingTranscription';
import { papelNaEquipe } from '@/lib/visaoDoMembro';
import type { EquipeDoMembroProps, PessoaDaEquipe } from '@/types/visaoDoMembro';

function Pessoa(props: { pessoa: PessoaDaEquipe; eu: boolean }) {
  const { pessoa, eu } = props;
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-md border px-3 py-2">
      <Avatar className="h-10 w-10 shrink-0">
        <AvatarImage src={pessoa.fotoUrl ?? undefined} alt={pessoa.nome} />
        <AvatarFallback className="text-xs">{initialsOf(pessoa.nome)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {pessoa.nome}
          {eu && <span className="ml-1.5 text-xs font-normal text-primary">você</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{papelNaEquipe(pessoa)}</p>
      </div>
    </li>
  );
}

/** A equipe com o papel de cada um, sem horas e sem custo (US-0086). */
export function EquipeDoMembro(props: EquipeDoMembroProps) {
  const { equipe, employeeId } = props;
  if (equipe.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" aria-hidden />
          <p className="font-medium text-foreground">Nenhuma pessoa alocada</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <section aria-label="Equipe" className="rounded-lg border bg-card p-5">
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {equipe.map((pessoa) => (
          <Pessoa key={pessoa.employeeId} pessoa={pessoa} eu={pessoa.employeeId === employeeId} />
        ))}
      </ul>
    </section>
  );
}
