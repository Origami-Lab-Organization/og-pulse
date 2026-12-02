import { Fragment } from 'react';
import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { superAdminTemPeloAtalho } from '@/lib/access/capabilities';
import { cn } from '@/lib/utils';
import { DOMAIN_LABELS, PROFILE_ADMIN_CAPABILITY } from '@/types/accessProfile';
import type { MatrizDePerfisProps } from '@/types/configuracaoTelas';
import type { TenantRoleWithUsage } from '@/types/accessProfile';
import { marcado, perfisCom } from '@/lib/configuracoes/matrizDePerfis';

/**
 * Matriz capacidade × perfil (US-0069, protótipo de 30/11/2026). A primeira coluna fica fixa e a
 * tabela rola na horizontal quando há muitos perfis; as capacidades vêm agrupadas por área. O
 * nome do perfil abre a gaveta com o nome, as capacidades e a remoção; o "N pessoas" leva à aba
 * Pessoas filtrada pelo perfil (US-0075).
 *
 * Célula alterada e ainda não salva ganha fundo de destaque, para o admin ver o que vai gravar.
 *
 * US-0066: o super-admin vem na primeira coluna, travado e marcado em tudo que o atalho dele dá. Não é um perfil (é a
 * pessoa que criou a conta), e o banco responde "sim" para ele em qualquer capacidade, menos nas
 * que nunca vão a cliente (`plataforma:ler-uso`, `prospeccao:gerar-insights`, 20261202215000).
 */
export function MatrizDePerfis(props: MatrizDePerfisProps) {
  const { roles, groups, gravado, alteracoes, onAlternar, onAbrirPerfil, bloquearGaveta, superAdmin, linkDasPessoas } = props;
  const colunas = roles.length + (superAdmin ? 1 : 0);
  const roleIds = roles.map((r) => r.id);
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="sticky left-0 z-10 min-w-64 bg-card">Capacidade</TableHead>
            {superAdmin && (
              <TableHead className="min-w-32 bg-muted/50 text-center align-bottom">
                <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                  <Lock aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />
                  Super-admin
                </span>
                <div className="text-xs font-normal text-muted-foreground">{superAdmin.rotulo}</div>
              </TableHead>
            )}
            {roles.map((role) => (
              <TableHead key={role.id} className="min-w-32 text-center align-bottom">
                <button
                  type="button"
                  onClick={() => onAbrirPerfil(role.id)}
                  disabled={bloquearGaveta}
                  className="rounded px-1 font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:no-underline disabled:opacity-60"
                >
                  {role.name}
                </button>
                <PessoasDoPerfil role={role} href={linkDasPessoas(role.id)} bloqueado={bloquearGaveta} />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group.domain}>
              <TableRow className="bg-muted hover:bg-muted">
                <TableCell colSpan={colunas + 1} className="sticky left-0 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {DOMAIN_LABELS[group.domain] ?? group.domain}
                </TableCell>
              </TableRow>
              {group.capabilities.map((cap) => {
                const ultimoQueGere =
                  cap.key === PROFILE_ADMIN_CAPABILITY && perfisCom(gravado, alteracoes, roleIds, cap.key) <= 1;
                return (
                  <TableRow key={cap.key}>
                    <TableCell className="sticky left-0 z-10 bg-card py-2" title={cap.description ?? undefined}>
                      <span>{cap.label}</span>
                      {cap.is_sensitive && <span className="ml-2 text-xs text-destructive">Dado sensível</span>}
                    </TableCell>
                    {superAdmin && (
                      <TableCell className="bg-muted/50 py-2 text-center">
                        <Checkbox checked={superAdminTemPeloAtalho(cap.key) || superAdmin.foraDoAtalho.has(cap.key)} disabled aria-label={`${cap.label} · Super-admin`} />
                      </TableCell>
                    )}
                    {roles.map((role) => {
                      const ligado = marcado(gravado, alteracoes, role.id, cap.key);
                      const pendente = alteracoes[role.id]?.[cap.key] !== undefined;
                      return (
                        <TableCell key={role.id} className={cn('py-2 text-center', pendente && 'bg-accent-subtle')}>
                          <Checkbox
                            checked={ligado}
                            disabled={ultimoQueGere && ligado}
                            onCheckedChange={() => onAlternar(role.id, cap.key)}
                            aria-label={`${cap.label} · ${role.name}`}
                          />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * "N pessoas" do cabeçalho: link para a aba Pessoas filtrada. Com alteração pendente na matriz,
 * vira texto, como o nome do perfil vira botão desativado.
 */
function PessoasDoPerfil({ role, href, bloqueado }: { role: TenantRoleWithUsage; href: string; bloqueado: boolean }) {
  // harness-ok: componente interno do cabeçalho da matriz.
  const texto = `${role.people_count} ${role.people_count === 1 ? 'pessoa' : 'pessoas'}`;
  const classe = 'font-mono text-xs font-normal text-muted-foreground';
  if (bloqueado) return <div className={classe}>{texto}</div>;
  return (
    <div className={classe}>
      <Link
        to={href}
        aria-label={`${texto} com o perfil ${role.name}`}
        className="rounded underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {texto}
      </Link>
    </div>
  );
}
