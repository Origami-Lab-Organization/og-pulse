import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ItemDoMenuDaLinha, ItemPerigoDoMenuDaLinha, MenuDaLinhaProps } from '@/types/botoes';

function ItemComum({ item }: { item: ItemDoMenuDaLinha }) {
  const Icone = item.icone;
  return (
    <DropdownMenuItem disabled={item.desativado} onSelect={item.onSelecionar}>
      {Icone && <Icone className="mr-2 h-4 w-4" />}
      {item.rotulo}
    </DropdownMenuItem>
  );
}

function ItemPerigo({ item, onConfirmar }: { item: ItemPerigoDoMenuDaLinha; onConfirmar: () => void }) {
  const Icone = item.icone;
  const selecionar = item.confirmacao ? onConfirmar : item.onSelecionar;
  return (
    <DropdownMenuItem
      disabled={item.desativado}
      onSelect={() => selecionar?.()}
      className="text-destructive focus:bg-destructive/10 focus:text-destructive"
    >
      {Icone && <Icone className="mr-2 h-4 w-4" />}
      {item.rotulo}
    </DropdownMenuItem>
  );
}

/**
 * O ⋯ das linhas de tabela e lista (padrão de botões, 02/12/2026): sempre visível, ghost 32px, com
 * nome acessível ("Mais ações de {nome}"). Itens comuns primeiro; o perigo por último, separado e em
 * vermelho. Se o perigo tem `confirmacao`, ele abre o `ConfirmarAcao` em vez de agir direto.
 */
export function MenuDaLinha(props: MenuDaLinhaProps) {
  const { rotuloAcessivel, itens = [], perigo, className } = props;
  const [confirmando, setConfirmando] = useState(false);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icone-sm" aria-label={rotuloAcessivel} className={className}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {itens.map((item) => (
            <ItemComum key={item.rotulo} item={item} />
          ))}
          {perigo && itens.length > 0 && <DropdownMenuSeparator />}
          {perigo && <ItemPerigo item={perigo} onConfirmar={() => setConfirmando(true)} />}
        </DropdownMenuContent>
      </DropdownMenu>
      {perigo?.confirmacao && (
        <ConfirmarAcao {...perigo.confirmacao} aberto={confirmando} onAbertoChange={setConfirmando} />
      )}
    </>
  );
}
