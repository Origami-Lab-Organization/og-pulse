import { useEffect, useState } from 'react';
import { clientService } from '@/services/clientService';
import { useAuth } from '@/contexts/AuthContext';
import { FiltroDeLinhaEServico } from '@/components/catalogo/FiltroDeLinhaEServico';
import type { EscolhaDoFiltro } from '@/lib/catalogo';
import type { PortfolioScope } from '@/types/portfolio';
import { SeletorDeAno } from '@/components/layout/SeletorDeAno';
import { intervaloDeAnos } from '@/lib/layout/seletorDeAno';
import { useAnosDosProjetos } from '@/hooks/useAnosComDado';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface PortfolioFiltersProps {
  clientId: string;
  /** Linha e serviço (US-0048). */
  escolha: EscolhaDoFiltro;
  year: string;
  /** Alcance: só os projetos de quem está logado, ou todos (US-0035). */
  scope: PortfolioScope;
  onClientChange: (value: string) => void;
  onEscolhaChange: (escolha: EscolhaDoFiltro) => void;
  onYearChange: (value: string) => void;
  onScopeChange: (value: PortfolioScope) => void;
  /** "Meus projetos | Todos": só para quem vê todos os projetos (`portfolio:ler`, US-0089). Padrão: sim. */
  mostraAlcance?: boolean;
}

interface ClientOption {
  id: string;
  company_name: string;
  trading_name: string | null;
}

const SCOPES: { value: PortfolioScope; label: string }[] = [
  { value: 'mine', label: 'Meus projetos' },
  { value: 'all', label: 'Todos' },
];

export function PortfolioFilters(props: PortfolioFiltersProps) {
  const { clientId, escolha, year, scope, onClientChange, onEscolhaChange, onYearChange, onScopeChange, mostraAlcance = true } = props;
  // A regra única do seletor (US-0081): do ano do primeiro projeto até o atual + 3, ou até o fim
  // do último projeto, se for depois.
  const { data: comProjeto } = useAnosDosProjetos();
  const anos = intervaloDeAnos({ primeiroComDado: comProjeto?.primeiro, ultimoComDado: comProjeto?.ultimo, atual: new Date().getFullYear() });
  const { employee } = useAuth();
  const tenantId = employee?.tenant_id;
  const [clients, setClients] = useState<ClientOption[]>([]);

  useEffect(() => {
    if (!tenantId) return;
    // US-0048: só clientes com projeto em andamento ou concluído há pouco. Sem o cancelado
    // (US-0090): o Portfólio não mostra o projeto cancelado.
    clientService.comProjetoRecente(tenantId).then(setClients).catch(() => setClients([]));
  }, [tenantId]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Filtro de Ano */}
      {/* O ano é sempre um ano: os indicadores falam de receita "em 2026" (US-0034). */}
      <SeletorDeAno valor={Number(year)} onChange={(ano) => onYearChange(String(ano))} min={anos.min} max={anos.max} rotuloAcessivel="Ano" />

      {/* Filtro de Cliente */}
      <Select value={clientId || '__all__'} onValueChange={v => onClientChange(v === '__all__' ? '' : v)}>
        <SelectTrigger className="w-[180px]">
          <SelectValue placeholder="Todos os clientes" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Todos os clientes</SelectItem>
          {clients.map(c => (
            <SelectItem key={c.id} value={c.id}>
              {c.trading_name || c.company_name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* US-0048: linha e serviço, sozinhos ou juntos; desativados num grupo próprio. */}
      <FiltroDeLinhaEServico value={escolha} onChange={onEscolhaChange} />

      {/* O alcance é escolha da tela; quem pode ler o quê continua no RLS. */}
      {mostraAlcance && <div role="group" aria-label="Alcance" className="flex h-10 overflow-hidden rounded-md border border-border">
        {SCOPES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={scope === option.value}
            onClick={() => onScopeChange(option.value)}
            className={
              scope === option.value
                ? 'bg-primary px-3 text-sm font-medium text-primary-foreground'
                : 'px-3 text-sm text-muted-foreground hover:bg-muted/60'
            }
          >
            {option.label}
          </button>
        ))}
      </div>}
    </div>
  );
}
