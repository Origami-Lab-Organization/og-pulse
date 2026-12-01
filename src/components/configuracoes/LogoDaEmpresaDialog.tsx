import { useEffect, useRef, useState } from 'react';
import { Building2, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useLogoDaEmpresa } from '@/hooks/useEmpresa';
import { TIPOS_DO_LOGO, erroDoLogo, inicialDaEmpresa } from '@/lib/configuracoes/empresa';
import { cn } from '@/lib/utils';
import type { AreaDeEnvioDoLogoProps, LogoDaEmpresaDialogProps, LogoEscolhido, QuadroDoLogoProps } from '@/types/empresa';

/**
 * Modal do logo (US-0066, parte 2): abre pelo quadrado da prévia. Escolher ou remover só muda a
 * prévia; o logo grava no Salvar do modal, fora do Salvar da tela.
 */

function QuadroDoLogo(props: QuadroDoLogoProps) {
  const { url, nome } = props;
  const inicial = inicialDaEmpresa(nome);
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-[120px] w-[120px] shrink-0 items-center justify-center overflow-hidden rounded-xl text-4xl font-bold',
        url ? 'border bg-card' : 'bg-primary text-primary-foreground',
      )}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-contain" /> : inicial || <Building2 className="h-10 w-10" />}
    </div>
  );
}

function AreaDeEnvio(props: AreaDeEnvioDoLogoProps) {
  const { erro, onArquivo } = props;
  const entrada = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const receber = (arquivo: File | undefined) => {
    if (arquivo) onArquivo(arquivo);
  };
  return (
    <button
      type="button"
      onClick={() => entrada.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => {
        e.preventDefault();
        setArrastando(false);
        receber(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        'flex min-h-[120px] flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-background p-3 text-center text-muted-foreground transition-colors',
        'hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        arrastando && 'border-primary bg-accent-subtle',
      )}
    >
      <Upload aria-hidden className="h-5 w-5" />
      <span className="text-sm font-semibold text-foreground">Escolher imagem</span>
      <span role={erro ? 'alert' : undefined} className={cn('text-xs', erro && 'font-medium text-destructive')}>
        {erro ?? 'PNG, JPG ou WebP · até 2 MB'}
      </span>
      <input
        ref={entrada}
        type="file"
        accept={TIPOS_DO_LOGO.join(',')}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          receber(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </button>
  );
}

export function LogoDaEmpresaDialog(props: LogoDaEmpresaDialogProps) {
  const { open, onOpenChange, logoUrl, nome } = props;
  const { enviar, remover } = useLogoDaEmpresa();
  const [escolhido, setEscolhido] = useState<LogoEscolhido | null>(null);
  const [tirar, setTirar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => () => {
    if (escolhido) URL.revokeObjectURL(escolhido.url);
  }, [escolhido]);

  useEffect(() => {
    if (open) return;
    setEscolhido(null);
    setTirar(false);
    setErro(null);
  }, [open]);

  const escolher = (arquivo: File) => {
    const problema = erroDoLogo(arquivo);
    setErro(problema);
    if (problema) return;
    setEscolhido({ arquivo, url: URL.createObjectURL(arquivo) });
    setTirar(false);
  };

  const salvar = async () => {
    try {
      if (escolhido) await enviar.mutateAsync(escolhido.arquivo);
      else await remover.mutateAsync();
      onOpenChange(false);
    } catch {
      // o hook já avisa a falha; o modal fica aberto para tentar de novo
    }
  };

  const previa = escolhido?.url ?? (tirar ? null : logoUrl);
  const salvando = enviar.isPending || remover.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Logo da empresa</DialogTitle>
        </DialogHeader>
        <div className="flex items-stretch gap-4">
          <QuadroDoLogo url={previa} nome={nome} />
          <AreaDeEnvio erro={erro} onArquivo={escolher} />
        </div>
        <DialogFooter className="items-center gap-2 sm:justify-start sm:space-x-0">
          {previa && (
            <Button
              type="button"
              variant="ghost"
              className="px-2 text-destructive hover:text-destructive"
              disabled={salvando}
              onClick={() => {
                setEscolhido(null);
                setTirar(!!logoUrl);
              }}
            >
              Remover logo
            </Button>
          )}
          <span className="hidden flex-1 sm:block" />
          <Button type="button" variant="outline" disabled={salvando} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" disabled={salvando || !(escolhido || tirar)} onClick={salvar}>
            {salvando && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
