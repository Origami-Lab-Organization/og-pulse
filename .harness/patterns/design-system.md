# Padrão: Design System & Conformidade de Jornada

> **Regra inegociável:** todo trabalho de UI ou de jornada DEVE ser validado contra:
> 1. **Design System** — `jornadas/docs/origami-ds.html` (Origami UI v1.1) — referência de **princípios**.
> 2. **Jornada relevante** — `jornadas/gp-comercial.md` e `jornadas/funcionario.md` — comportamento, nomenclatura e critérios.
>
> Antes de criar/alterar tela, componente, rota ou copy: abra os dois docs e confirme princípios, estados, acessibilidade e nomenclatura.

## Fonte de verdade (decisão — NÃO retokenizar)

O app já está implementado no tema **v1.0** (`src/index.css` + tokens shadcn). A decisão do time é **manter como está** e **seguir o padrão a partir de agora** — sem re-tokenizar e sem alterar o que já foi desenvolvido.

- **VALORES** (cor, tipografia, raio, espaço): vêm do **tema implementado** — `src/index.css` e tokens shadcn (`bg-background`, `text-primary`, `text-muted-foreground`, `text-foreground`, `--primary`, `--success`, `--warning`, `--destructive`, `--border`, `--ring`, `--radius`, `bg-gradient-brand`, classes `ol-*`). **Não** introduzir a paleta v1.1 (`#0E895D`, Carbon/Ivory) nem JetBrains Mono em telas novas — isso quebraria a consistência com o app atual.
- **PRINCÍPIOS** (do `origami-ds.html`): usar **tokens** e nunca hex/cores avulsas; estados **hover/focus/active/disabled**; **foco visível**; **WCAG 2.1 AA**; light-first; elevação contida (até 3 níveis); espaçamento base 4px.
- **COMPORTAMENTO e nomenclatura**: das jornadas (`jornadas/*.md`).
- **Código já desenvolvido**: preservado como está — não há refactor retroativo.

> A adoção da paleta v1.1 do `origami-ds.html` (Sea Green `#0E895D`, JetBrains Mono, etc.) seria uma **re-tokenização do projeto inteiro** — está **fora de escopo** e, se um dia for desejada, exige **ADR próprio**. Até lá, o `origami-ds.html` serve como referência de princípios, não de valores.

## Nomenclatura de domínio (jornadas)

- Comercial: usar **Oportunidade / Pipeline / Orçamentos** — **nunca** "Lead", "CRM" ou "Funil" na interface (ver `gp-comercial.md` J2).
- Confirmar termos no `.harness/domain-glossary.md` antes de criar copy.

## Topo, abas e barra da lista (Victor Couto, 02/12/2026)

Toda tela de lista segue a mesma ordem, de cima para baixo:

1. **Topo** (`AppHeader`): só o título da página e a trilha (breadcrumbs), quando houver. Não leva
   nenhum botão de ação. **Exceção:** o olho de ocultar valores continua no topo, porque vale para o
   sistema inteiro.
   - As **ações da página** (criar, salvar, descartar, versões, exportar) ficam no canto superior
     direito do **corpo**, à direita da primeira linha que a tela já tem. Nunca ganham uma linha só
     de botões: "botões no topo direito aproveitando melhor os espaços para não ter quebras de
     linha apenas com botões".
     - Tela com abas: as ações ficam à direita da linha das abas.
     - Tela que começa pela barra da lista: as ações ficam à direita da barra, depois do total.
     - Tela que começa por um cartão: as ações ficam à direita do cabeçalho do primeiro cartão.
     - No celular, as ações quebram dentro da mesma linha.
     - Para posicionar as ações, a tela põe o `EncaixeDasAcoes` (`src/components/layout/AcoesDaPagina.tsx`)
       na sua primeira linha. As ações chegam pelo `AcoesDaPagina` de sempre (`BotaoNovo`,
       `BarraDeSalvar`). Sem encaixe, o `AppLayout` usa uma linha de reserva alinhada à direita.
       Hoje vale em /configuracoes (flag `acoesNoCorpo` do `AppLayout`); as outras telas entram
       quando forem tocadas.
   - Busca, filtros, toggles e seletores de período ou visão também não ficam no topo.
2. **Abas:** em linha própria, sem busca nem filtros. Um botão de criar aba, como "+ Linha", pode
   fechar a linha, antes das ações da página.
3. **Barra da lista** (`src/components/layout/BarraDaLista.tsx`): fica logo abaixo das abas e acima
   da lista, com `flex-wrap`. A ordem é: busca à esquerda, depois filtros e toggles, e o total de
   itens à direita, quando houver.
4. **Busca** (`src/components/layout/CampoDeBusca.tsx`): sempre o mesmo componente.
   - Altura `h-9`, a mesma dos botões `size="sm"` e dos filtros.
   - Lupa à esquerda; o "×" e o Esc limpam.
   - `aria-label` obrigatório e placeholder curto, sem texto de ajuda.
   - Largura toda no celular e `sm:max-w-xs` no desktop.
   - Nunca muda a altura da linha em que está.

**Botões:** variantes, tamanhos, lugar de cada botão, a confirmação única (`ConfirmarAcao`), o menu da
linha (`MenuDaLinha`), os rótulos e o carregamento seguem `botoes.md` (aprovado pelo Victor em
02/12/2026; entra no main com a US-0080).

**Aplicação:**
- As telas de Configurações adotam o padrão nos PRs da frente de Configurações.
- As demais telas adotam quando forem tocadas. Não há varredura retroativa.

## Checklist de conformidade (antes de entregar UI)

- [ ] Consultei `origami-ds.html` (princípios) e a jornada relevante (comportamento)?
- [ ] Usei tokens do tema implementado (sem hex/cores avulsas)?
- [ ] Mantive consistência visual com o app atual (não introduzi paleta/fonte v1.1)?
- [ ] Estados hover/focus/active/disabled e foco visível presentes?
- [ ] Contraste WCAG AA?
- [ ] Nomenclatura conforme a jornada e o glossário?
- [ ] Topo só com título e trilha; ações à direita da primeira linha do corpo; busca, filtros e toggles na barra da lista?
