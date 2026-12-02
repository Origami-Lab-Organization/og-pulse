import { Fragment } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { DOMAIN_LABELS, PROFILE_ADMIN_CAPABILITY } from '@/types/accessProfile';
import type { MatrizDePerfisProps } from '@/types/configuracaoTelas';
import { marcado, perfisCom } from '@/lib/configuracoes/matrizDePerfis';

/**
 * Matriz capacidade × perfil (US-0069, protótipo de 30/11/2026). A primeira coluna fica fixa e a
 * tabela rola na horizontal quando há muitos perfis; as capacidades vêm agrupadas por área. O
 * nome do perfil abre a gaveta com as pessoas, o nome e a remoção.
 *
 * Célula alterada e ainda não salva ganha fundo de destaque, para o admin ver o que vai gravar.
 */
export function MatrizDePerfis(props: MatrizDePerfisProps) {
  const { roles, groups, gravado, alteracoes, onAlternar, onAbrirPerfil, bloquearGaveta } = props;
  const roleIds = roles.map((r) => r.id);
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="sticky left-0 z-10 min-w-64 bg-card">Capacidade</TableHead>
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
                <div className="font-mono text-xs font-normal text-muted-foreground">
                  {role.people_count} {role.people_count === 1 ? 'pessoa' : 'pessoas'}
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group.domain}>
              <TableRow className="bg-muted hover:bg-muted">
                <TableCell colSpan={roles.length + 1} className="sticky left-0 py-1.5 text-xs font-semibold text-muted-foreground">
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
