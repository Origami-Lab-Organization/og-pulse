import { Plus } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { OpcaoDoPopoverProps, PerfilDeAcesso, QuemRecebeProps, TituloDoPopoverProps } from '@/types/alertas';

/** Quem recebe um aviso (US-0073): o responsável do contexto, que pode ser desligado, e perfis a mais. */

const CHIP = 'inline-flex h-[26px] items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium';

function OpcaoDoPopover(props: OpcaoDoPopoverProps) {
  const { rotulo, marcado, onChange } = props;
  return (
    <label className={cn('flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px]', marcado && 'bg-muted/60')}>
      <Checkbox checked={marcado} onCheckedChange={(v) => onChange(v === true)} />
      {rotulo}
    </label>
  );
}

function TituloDoPopover(props: TituloDoPopoverProps) {
  const { children } = props;
  return <p className="mx-2 mb-1 mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>;
}

function alternar(perfis: string[], id: string, marcado: boolean): string[] {
  return marcado ? [...perfis, id] : perfis.filter((p) => p !== id);
}

export function QuemRecebe(props: QuemRecebeProps) {
  const { definicao, responsavel, perfis, todosOsPerfis, disabled, onResponsavel, onPerfis } = props;
  const escolhidos: PerfilDeAcesso[] = todosOsPerfis.filter((p) => perfis.includes(p.id));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {definicao.responsavel && (
        <span
          className={cn(
            CHIP,
            'border-transparent',
            responsavel ? 'bg-accent-subtle text-primary-deep' : 'bg-muted text-muted-foreground line-through',
          )}
        >
          {definicao.responsavel}
        </span>
      )}
      {escolhidos.map((p) => (
        <span key={p.id} className={cn(CHIP, 'bg-card')}>
          {p.nome}
        </span>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="inline-flex h-[26px] items-center gap-1 rounded-full border border-dashed border-input px-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Perfil
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-1.5" aria-label={`Quem recebe ${definicao.nome}`}>
          {definicao.responsavel && (
            <>
              <TituloDoPopover>Responsável</TituloDoPopover>
              <OpcaoDoPopover rotulo={definicao.responsavel} marcado={responsavel} onChange={onResponsavel} />
            </>
          )}
          <TituloDoPopover>Perfis</TituloDoPopover>
          {todosOsPerfis.map((p) => (
            <OpcaoDoPopover
              key={p.id}
              rotulo={p.nome}
              marcado={perfis.includes(p.id)}
              onChange={(v) => onPerfis(alternar(perfis, p.id, v))}
            />
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
}
