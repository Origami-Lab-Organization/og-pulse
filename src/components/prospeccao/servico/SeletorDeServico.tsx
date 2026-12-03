import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useServicosParaEscolher } from '@/hooks/useServicoDaOportunidade';
import { MARCA_DE_DESATIVADO } from '@/lib/catalogo.constants';
import type { PropsDoSeletorDeServico } from '@/types/servicoDaOportunidade';

/** O serviço da Oportunidade (US-0091): um campo só, com os serviços ativos como "Linha › Serviço". */
export function SeletorDeServico(props: PropsDoSeletorDeServico) {
  const { id, valor, onChange, desativado = false, rotulo } = props;
  const opcoes = useServicosParaEscolher(valor || null);
  return (
    <div className="space-y-1">
      {rotulo && <Label htmlFor={id} className="text-xs text-muted-foreground">{rotulo}</Label>}
      <Select value={valor} onValueChange={onChange} disabled={desativado}>
        <SelectTrigger id={id} aria-label={rotulo ? undefined : 'Serviço'}>
          <SelectValue placeholder="Escolha" />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.rotulo}
              {o.desativado && <span className="ml-1.5 text-xs text-muted-foreground">— {MARCA_DE_DESATIVADO}</span>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
