import { useRef, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { CampoDeBuscaProps } from '@/types/layout';

const TECLA_QUE_LIMPA = 'Escape';

/**
 * A busca das listas (padrão de 02/12/2026): lupa à esquerda, "x" e Esc limpam. Mesma altura
 * dos botões `size="sm"` e dos filtros (`h-9`), para a barra não mudar de altura. Ocupa a linha
 * inteira no celular e até `max-w-xs` no desktop.
 */
export function CampoDeBusca(props: CampoDeBuscaProps) {
  const { valor, onChange, rotuloAcessivel, placeholder, maxLength, className } = props;
  const campo = useRef<HTMLInputElement>(null);

  const limpar = () => {
    onChange('');
    campo.current?.focus();
  };

  // Com texto, o Esc só limpa: não fecha o diálogo nem a gaveta em volta.
  const aoTeclar = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== TECLA_QUE_LIMPA || !valor) return;
    e.preventDefault();
    e.stopPropagation();
    onChange('');
  };

  return (
    <div className={cn('relative w-full min-w-0 sm:max-w-xs', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={campo}
        type="search"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={aoTeclar}
        placeholder={placeholder}
        aria-label={rotuloAcessivel}
        maxLength={maxLength}
        autoComplete="off"
        className="h-9 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {valor && (
        <button
          type="button"
          onClick={limpar}
          aria-label="Limpar a busca"
          className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
