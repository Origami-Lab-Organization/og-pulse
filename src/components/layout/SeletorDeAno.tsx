import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { anosDoIntervalo } from '@/lib/layout/seletorDeAno';
import type { SeletorDeAnoProps } from '@/types/layout';

/**
 * O seletor de ano único do sistema (US-0081, Victor, 02/12/2026): um Select com o ano, na altura
 * da barra da lista (h-9), que abre a lista dos anos do intervalo, do mais recente para trás, com o
 * mostrado marcado. Sem setas: a lista toda já está à vista. Setas navegam, Enter escolhe, Esc fecha.
 */
export function SeletorDeAno(props: SeletorDeAnoProps) {
  const { valor, onChange, min, max, rotuloAcessivel, desativado, className } = props;
  return (
    <Select value={String(valor)} onValueChange={(v) => onChange(Number(v))} disabled={desativado}>
      <SelectTrigger aria-label={rotuloAcessivel} className={cn('h-9 w-[5.75rem] gap-1 font-mono tabular-nums', className)}>
        <SelectValue>{valor}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {anosDoIntervalo({ min, max }).map((ano) => (
          <SelectItem key={ano} value={String(ano)} className="font-mono tabular-nums">
            {ano}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
