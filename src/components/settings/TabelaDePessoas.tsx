import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { cn } from '@/lib/utils';
import {
  linhaAlterada,
  perfilNaTela,
  textoDoSelo,
  TODOS_OS_PERFIS,
  travaDaPessoa,
} from '@/lib/configuracoes/pessoasDosPerfis';
import { EMPLOYEE_STATUS_LABELS, type EmployeeStatus } from '@/types/employee';
import { SituacaoDasPessoas, type PersonWithRole, type SeloDeExcecao } from '@/types/accessProfile';
import type { FiltrosDasPessoasProps, LinhaDaPessoaProps, TabelaDePessoasProps } from '@/types/configuracaoTelas';

/**
 * Aba Pessoas de Perfis de acesso (US-0075, protótipo de 02/12/2026): quem tem cada perfil, com o
 * perfil trocado na própria linha. Linha alterada ganha o mesmo destaque da célula pendente da
 * matriz; o super-admin e a própria pessoa ficam travados, como o banco exige.
 */

const ROTA_DAS_EXCECOES = '/configuracoes/excecoes';

/** Situações que não ganham selo: o normal (ativo) e o convite pendente, que tem selo próprio. */
/** Selo da linha: uma palavra só, nunca quebra nem encolhe. */
const SELO = 'shrink-0 whitespace-nowrap';

const SITUACOES_SEM_SELO: ReadonlySet<string> = new Set<EmployeeStatus>(['ativo', 'aguardando_confirmacao']);

const OPCOES_DE_SITUACAO: readonly { valor: SituacaoDasPessoas; rotulo: string }[] = [
  { valor: SituacaoDasPessoas.ATIVAS, rotulo: 'Ativos' },
  { valor: SituacaoDasPessoas.EM_DESLIGAMENTO, rotulo: 'Em desligamento' },
  { valor: SituacaoDasPessoas.DESLIGADAS, rotulo: 'Desligados' },
  { valor: SituacaoDasPessoas.TODAS, rotulo: 'Todos' },
];

export function FiltrosDasPessoas(props: FiltrosDasPessoasProps) {
  const { busca, onBuscar, perfilFiltrado, onFiltrar, situacao, onSituacao, roles } = props;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-56">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={busca} onChange={(e) => onBuscar(e.target.value)} placeholder="Buscar pessoa" aria-label="Buscar pessoa" className="h-8 pl-8" />
      </div>
      <Select value={situacao} onValueChange={(v) => onSituacao(v as SituacaoDasPessoas)}>
        <SelectTrigger aria-label="Filtrar por situação" className="h-8 w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPCOES_DE_SITUACAO.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={perfilFiltrado ?? TODOS_OS_PERFIS} onValueChange={(v) => onFiltrar(v === TODOS_OS_PERFIS ? null : v)}>
        <SelectTrigger aria-label="Filtrar por perfil" className="h-8 w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS_OS_PERFIS}>Todos os perfis</SelectItem>
          {roles.map((r) => (
            <SelectItem key={r.id} value={r.id}>
              {r.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SeloDaSituacao({ pessoa }: { pessoa: PersonWithRole }) {
  // harness-ok: componente interno de exibição; a única prop é a pessoa.
  if (SITUACOES_SEM_SELO.has(pessoa.status)) return null;
  return <Badge variant="neutral" className={SELO}>{EMPLOYEE_STATUS_LABELS[pessoa.status as EmployeeStatus] ?? pessoa.status}</Badge>;
}

function SelosDaPessoa({ pessoa, excecoes }: { pessoa: PersonWithRole; excecoes: SeloDeExcecao[] }) {
  // harness-ok: componente interno de exibição.
  if (!pessoa.convitePendente && excecoes.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {pessoa.convitePendente && <Badge variant="neutral" className={SELO}>Convite pendente</Badge>}
      {excecoes.map((selo) => (
        <Link key={selo.capability} to={ROTA_DAS_EXCECOES} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Badge variant={selo.concede ? 'success' : 'warning'} className={SELO}>{textoDoSelo(selo)}</Badge>
        </Link>
      ))}
    </div>
  );
}

function NomeDaPessoa({ pessoa, ehVoce }: { pessoa: PersonWithRole; ehVoce: boolean }) {
  // harness-ok: componente interno de exibição.
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {pessoa.nome}
      {ehVoce && <Badge variant="neutral" className={SELO}>Você</Badge>}
      <SeloDaSituacao pessoa={pessoa} />
    </span>
  );
}

/** Rótulo acessível do seletor: a própria linha diz "Seu perfil", como no protótipo. */
function rotuloDoSeletor(props: LinhaDaPessoaProps): string {
  return props.trava.ehVoce ? 'Seu perfil' : `Perfil de ${props.pessoa.nome}`;
}

function SeletorDePerfil(props: LinhaDaPessoaProps & { idDoErro: string }) {
  const { roles, perfil, alterada, trava, erro, desativada, onEscolher, idDoErro } = props;
  const comErro = !!erro;
  return (
    <Select value={perfil ?? undefined} onValueChange={onEscolher} disabled={trava.travada || desativada}>
      <SelectTrigger
        aria-label={rotuloDoSeletor(props)}
        aria-invalid={comErro || undefined}
        aria-describedby={comErro ? idDoErro : undefined}
        className={cn('h-8 w-48', alterada && 'border-accent', comErro && 'border-destructive')}
      >
        <SelectValue placeholder="Sem perfil" />
      </SelectTrigger>
      <SelectContent>
        {roles.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LinhaDaPessoa(props: LinhaDaPessoaProps) {
  const { pessoa, alterada, trava, excecoes, erro } = props;
  const idDoErro = `erro-perfil-${pessoa.userId}`;
  return (
    <TableRow data-alterada={alterada || undefined} className={cn(alterada && 'bg-accent-subtle hover:bg-accent-subtle')}>
      <TableCell className="font-medium">
        <NomeDaPessoa pessoa={pessoa} ehVoce={trava.ehVoce} />
      </TableCell>
      <TableCell className="text-muted-foreground">{pessoa.cargo || '—'}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <SeletorDePerfil {...props} idDoErro={idDoErro} />
          {trava.ehSuperAdmin && <Badge variant="neutral" className={SELO}>Super-admin</Badge>}
          {alterada && <span className="sr-only">Alterado</span>}
        </div>
        {erro && (
          <p id={idDoErro} className="mt-1 text-xs text-destructive">
            {erro}
          </p>
        )}
      </TableCell>
      <TableCell>
        <SelosDaPessoa pessoa={pessoa} excecoes={excecoes} />
      </TableCell>
    </TableRow>
  );
}

export function TabelaDePessoas(props: TabelaDePessoasProps) {
  const { pessoas, roles, alteracoes, contexto, excecoes, erros, somenteLeitura, onEscolher } = props;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-48">Pessoa</TableHead>
            <TableHead>Cargo</TableHead>
            <TableHead className="w-64">Perfil</TableHead>
            <TableHead className="w-56">Exceções</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pessoas.length === 0 && <LinhaVazia colunas={4} texto="Nenhuma pessoa" />}
          {pessoas.map((pessoa) => (
            <LinhaDaPessoa
              key={pessoa.userId}
              pessoa={pessoa}
              roles={roles}
              perfil={perfilNaTela(pessoa, alteracoes)}
              alterada={linhaAlterada(pessoa, alteracoes)}
              trava={travaDaPessoa(pessoa, contexto)}
              excecoes={excecoes.get(pessoa.userId) ?? []}
              erro={erros[pessoa.userId]}
              desativada={somenteLeitura}
              onEscolher={(roleId) => onEscolher(pessoa, roleId)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
