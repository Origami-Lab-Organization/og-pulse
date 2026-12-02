import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  // DS Origami UI: retangular (raio 8px), foco visível, hover ESCURECE (cor sólida, nunca opacity)
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold leading-none ring-offset-background transition-colors duration-fast ease-ds focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-px disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground disabled:translate-y-0 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive-hover",
        outline: "border border-input bg-background text-foreground hover:bg-muted hover:border-muted-foreground",
        // Legado (padrão de botões, 02/12/2026): igual ao outline; sai aos poucos, nas levas por área.
        secondary: "border border-input bg-card text-foreground hover:bg-muted",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        link: "font-medium text-primary underline-offset-4 hover:underline hover:text-primary-hover",
        // Legado: sai aos poucos. Não usar em tela nova.
        gradient: "bg-gradient-brand text-white font-semibold hover:opacity-90",
      },
      size: {
        default: "h-10 px-4 py-2.5",
        sm: "h-9 px-3 text-[0.8125rem]",
        lg: "h-11 px-[22px] text-[0.9375rem]",
        // Legado: ícone de 40px. Use `icone` (36px, barras) ou `icone-sm` (32px, linhas).
        icon: "h-10 w-10 p-0",
        icone: "h-9 w-9 p-0",
        "icone-sm": "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Spinner no lugar do ícone, rótulo fixo e botão travado (padrão de botões, 02/12/2026). */
  carregando?: boolean;
}

const Spinner = () => <Loader2 className="animate-spin" aria-hidden="true" data-carregando="" />;

/** O primeiro filho que é elemento (não texto) é o ícone: ele dá lugar ao spinner. */
function trocaIconePeloSpinner(children: React.ReactNode): React.ReactNode {
  const filhos = React.Children.toArray(children);
  const primeiro = filhos[0];
  if (React.isValidElement(primeiro)) return [<Spinner key="carregando" />, ...filhos.slice(1)];
  return [<Spinner key="carregando" />, ...filhos];
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, carregando = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const conteudo = carregando && !asChild ? trocaIconePeloSpinner(children) : children;
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || carregando}
        aria-busy={carregando || undefined}
        {...props}
      >
        {conteudo}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
