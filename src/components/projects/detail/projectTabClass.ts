/**
 * Aba estilo underline do detalhe do projeto. Anula o visual de pílula do TabsTrigger base
 * (bg/shadow) e aplica sublinhado verde escuro no estado ativo. Uma só para a tela completa e a do
 * membro (US-0086).
 */
export const projectTabClass =
  "relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2.5 font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary-deep data-[state=active]:bg-transparent data-[state=active]:text-primary-deep data-[state=active]:shadow-none";
