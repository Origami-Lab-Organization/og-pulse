import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ControleSegmentadoProps } from '@/types/configuracaoUi';

/**
 * Escolha única entre poucas opções, com trilho (US-0069): tema, regime, ano, dia. A opção
 * escolhida sobe como um botão; as outras ficam no trilho e continuam com cara de opção.
 */
export function ControleSegmentado(props: ControleSegmentadoProps) {
  const { valor, opcoes, onChange, rotuloAcessivel, disabled } = props;
  return (
    <ToggleGroup
      type="single"
      value={valor}
      onValueChange={(v) => v && onChange(v)}
      aria-label={rotuloAcessivel}
      disabled={disabled}
      className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5"
    >
      {opcoes.map((o) => (
        <ToggleGroupItem
          key={o.valor}
          value={o.valor}
          className="h-7 rounded-md px-3 text-[13px] font-medium text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm"
        >
          {o.rotulo}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
