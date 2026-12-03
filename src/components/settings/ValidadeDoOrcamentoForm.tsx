import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { useGravarValidadePadrao, useValidadePadrao } from '@/hooks/useEstadoDoOrcamento';
import { useParteDoSalvarJunto, useSalvarJunto } from '@/hooks/useSalvarJunto';

const MINIMO = 1;
const MAXIMO = 365;

function diasValidos(texto: string): boolean {
  const valor = Number(texto);
  return texto.trim().length > 0 && Number.isInteger(valor) && valor >= MINIMO && valor <= MAXIMO;
}

/**
 * Validade padrão do orçamento enviado sem data (US-0058): 15 dias, até o admin mudar.
 *
 * Desde o merge com o padrão de telas (US-0069/US-0075, 02/12/2026) é uma parte do Salvar único do
 * Financeiro, como as metas do portfólio: sem botão próprio, e gravar a validade não gera versão da
 * política de preço. Valor fora de 1 a 365 trava o Salvar da tela.
 */
export function ValidadeDoOrcamentoForm() {
  const { data: dias, isLoading } = useValidadePadrao();
  const gravar = useGravarValidadePadrao();
  const salvo = dias != null ? String(dias) : '';
  const [texto, setTexto] = useState('');
  useEffect(() => setTexto(salvo), [salvo]);

  const sujo = texto !== salvo;
  useParteDoSalvarJunto({
    sujo,
    bloqueado: sujo && !diasValidos(texto),
    salvar: async () => {
      await gravar.mutateAsync(Number(texto));
    },
    descartar: () => setTexto(salvo),
  });
  // Enter no campo vale o Salvar da tela, que grava também o que mudou nas outras partes.
  const salvarTela = useSalvarJunto().salvar;

  return (
    <CartaoDeConfiguracao titulo="Validade do orçamento" semRecuo>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void salvarTela();
        }}
      >
        <div className="flex min-h-[56px] items-center justify-between gap-4 px-5 py-2">
          <Label htmlFor="validade-padrao" className="flex-1 text-sm font-normal text-muted-foreground">
            Dias depois do envio
          </Label>
          <Input
            id="validade-padrao"
            type="number"
            inputMode="numeric"
            min={MINIMO}
            max={MAXIMO}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={isLoading}
            aria-invalid={sujo && !diasValidos(texto)}
            className="h-9 w-28 text-right font-mono tabular-nums"
          />
        </div>
      </form>
    </CartaoDeConfiguracao>
  );
}
