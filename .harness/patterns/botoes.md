# Padrão: Botões

> Aprovado por Victor Couto em 02/12/2026, sobre o quadro
> https://claude.ai/artifact/2Xx8NVxzp5c3xLhcKHRhGS#artboard-PadraoBotoes.
> Vale para o sistema todo. Tela nova nasce no padrão; tela antiga entra nas levas por área.
> Primeira leva (peças base e riscos): US-0080.

Levantamento de 02/12/2026: ~900 botões, ~180 feitos à mão, ~15 ações que apagavam sem confirmar e
~12 exclusões confirmadas com botão verde.

## 1. Quatro variantes, uma função cada

| Variante | `variant` | Para quê |
|---|---|---|
| Primário | `default` | A ação que conclui. **Uma por contexto** (tela, cartão, diálogo). |
| Secundário | `outline` | Apoio ("Exportar") e o **Cancelar** dos diálogos. |
| Discreto | `ghost` | Terciário: limpar, ver mais, ícone de linha. |
| Perigo | `destructive` | **Só** para excluir, remover, desligar, recusar, desconectar, desfazer e cancelar algo real. **Sólido na confirmação; discreto vermelho dentro de formulário.** |

- Hover por token sólido (`hover:bg-destructive-hover`, `hover:bg-primary-hover`), **nunca por opacidade** (`/90`).
- Desativado: fundo neutro (`disabled:bg-muted`), já no `Button`.
- **Saem, aos poucos:** `secondary` (igual ao outline), `gradient`, `bg-primary-deep`, `rounded-full`,
  alturas à mão (`h-6`, `h-7`) e **vermelho por classe** (`bg-destructive ...` num botão comum). No
  código estão marcados como legados; não usar em tela nova.

## 2. Três tamanhos

| Tamanho | `size` | Onde |
|---|---|---|
| sm · 36px | `sm` | Tudo dentro da tela. |
| padrão · 40px | `default` | Rodapé de diálogo e estado vazio. |
| ícone 36px | `icone` | Barras (barra da lista, cabeçalho de cartão). |
| ícone 32px | `icone-sm` | Linhas de tabela e lista. |

`icon` (40px) é legado. Exceção única: a batida de ponto da Jornada continua grande.

## 3. Onde fica cada botão

- **Ações da página:** à direita da primeira linha da tela, pelo `AcoesDaPagina` no `EncaixeDasAcoes`
  (abas, `BarraDaLista` ou cabeçalho do primeiro cartão). Topo só com título e trilha. Secundárias à
  esquerda, primário por último. Excluir a página **nunca** aqui: vai no menu ⋯.
- **Cabeçalho de cartão:** "Editar" e "+ Adicionar X" à direita do título.
- **Linha de tabela:** no máximo **1 ícone visível + o menu ⋯** (`MenuDaLinha`), sempre visível, no
  fim. Excluir é o **último item** do menu, em vermelho, depois de um separador.
- **Diálogo e Sheet:** Cancelar → primário, à direita. O **Excluir do registro fica à esquerda**,
  discreto vermelho, e abre a confirmação. Edição inline segue a mesma ordem.
- **Assistente:** Voltar à esquerda; Pular e Continuar à direita; o último passo usa o verbo da ação
  ("Cadastrar pessoa").

## 4. Confirmação única

Toda ação destrutiva confirma com o `ConfirmarAcao`:

- **Título em pergunta:** `Excluir “Licença de software”?`
- **Corpo curto, opcional:** o que acontece depois ("O custo sai do projeto e da margem.").
- **Rodapé:** `Cancelar` (secundário, com o foco inicial) → botão perigo à direita, **com o verbo
  explícito** ("Excluir", "Remover", "Cancelar solicitação"). Quando a própria ação cancela algo
  ("Cancelar solicitação", "Cancelar custo", "Marcar como cancelado"), o botão de sair é **`Voltar`**,
  para os dois não dizerem a mesma coisa — o `ConfirmarAcao` troca sozinho (Victor Couto, 03/12/2026).
- **Nunca verde. Nunca `confirm()` do navegador** (o teste `src/test/botoes.sem-confirm-nativo.test.ts`
  falha se aparecer um).
- Confirmação **não destrutiva** (reabrir mês, iniciar processo) usa `perigo={false}`: primário, com o
  verbo.

## 5. Carregando e desativado

- Spinner **no lugar do ícone**, **rótulo fixo**, botão travado: `<Button carregando>`.
- Não trocar o texto por "Salvando...", "Excluindo...".

## 6. Rótulos

| Ação | Usar | Não usar |
|---|---|---|
| Criar na página | Novo papel · Nova oportunidade | Criar X, Cadastrar, + X, Adicionar Funcionário |
| Criar dentro de um registro | Adicionar custo · Adicionar pessoa | Incluir, + Card, Novo Item |
| Gravar | Salvar · Salvar nova versão (só com vigência) | Salvar Alterações, Atualizar, Confirmar e celebrar! |
| Sair sem efeito | Cancelar (edita) · Fechar (só lê) · Voltar (assistente, ou ao lado de uma ação que cancela) | Cancelar para desfazer algo real (cancelar férias → "Cancelar solicitação") |
| Apagar | Excluir (some) · Remover (tira o vínculo) · Arquivar · Desativar | Apagar, Excluir / Arquivar no mesmo item |
| Aprovação | Aprovar · Recusar | Rejeitar |
| Erro | Tentar de novo | Tentar novamente |
| Escrita | Só a primeira maiúscula; termos do domínio (Oportunidade, Pipeline) | Novo Desligamento, Confirmar Envio, Lead |
| Ícone | À esquerda (+ em Novo/Adicionar); seta → só em "abrir/avançar"; ícone sozinho com nome acessível e dica | `mr-2` somado ao espaço do botão; ícone sem nome |

## 7. Peças

| Peça | Onde | Para quê |
|---|---|---|
| `Button` com `carregando`, `icone`, `icone-sm` | `src/components/ui/button.tsx` | Carregamento no padrão e ícones de 36/32px, sem altura à mão. |
| `ConfirmarAcao` | `src/components/ui/confirmar-acao.tsx` | A confirmação única: `titulo`, `descricao?`, `rotuloConfirmar`, `perigo` (padrão `true`), `onConfirmar` (pode ser assíncrona: fica carregando e só fecha quando termina; se falhar, fica aberta), `carregando`, `confirmarDesativado`, `motivoDesativado` (o porquê do verbo travado, numa dica ao passar ou focar, quando não há como destravar ali; US-0088). Forma controlada (`aberto`/`onAbertoChange`) ou com `gatilho`. Contrato em `src/types/botoes.ts`. |
| `useConfirmarAcao` | `src/hooks/useConfirmarAcao.tsx` | Uma confirmação para várias ações da mesma tela: `pedir({ titulo, rotuloConfirmar, onConfirmar })` e `{confirmacao}` no JSX. |
| `MenuDaLinha` | `src/components/ui/menu-da-linha.tsx` | O ⋯ das linhas: ghost `icone-sm`, `rotuloAcessivel` obrigatório ("Mais ações de {nome}"), `itens` e o `perigo` por último, separado e vermelho; com `confirmacao`, abre o `ConfirmarAcao`. |
| `AlertDialogAction variant="destructive"` | `src/components/ui/alert-dialog.tsx` | Para o AlertDialog antigo que ainda não migrou: o padrão continua o primário (confirmações não destrutivas dependem dele). |
| `EncaixeDasAcoes` / `AcoesDaPagina` | `src/components/layout/AcoesDaPagina.tsx` | Onde as ações da página aparecem. |
| `BarraDaLista` | `src/components/layout/BarraDaLista.tsx` | Busca, filtros e total; as ações da página à direita quando é a primeira linha. |
| `SeletorDeAno` | `src/components/layout/SeletorDeAno.tsx` | O único jeito de escolher o ano de uma tela (seção 8). Regra em `src/lib/layout/seletorDeAno.ts`; contrato em `src/types/layout.ts`. |

A vir, nas próximas levas: `ControleSegmentado` e `Tabs` (uma peça para alternar visões; abas para
trocar de conteúdo) e o olho de ocultar valores pelo layout em toda tela com dinheiro.

## 8. Seletor de ano

> Decisão do Victor Couto, 02/12/2026 (US-0081). Vale para toda tela que escolhe um ano.

- **Uma peça só:** o `SeletorDeAno`. Nada de setas ‹ ›, controle segmentado com anos, `Select` de ano
  feito à mão ou "Ano atual" solto.
- **Só a lista (drop):** um `Select` com o ano à vista, na altura da barra (`h-9`), que abre a lista dos
  anos **do mais recente para trás**, com o mostrado marcado. Sem setas e sem o item "Ano atual": a
  lista toda já está à vista.
- **Os anos, igual em todas as telas:** do **primeiro ano com dado** (ou do atual, sem dado) **até o atual
  + 3**. Se a tela já tem dado depois disso (alocação planejada mais longe), vai até o **último ano com
  dado**. Não há limite por tela. A conta é do `intervaloDeAnos({ primeiroComDado, ultimoComDado, atual })`.
- **Onde fica:** na `BarraDaLista` (ou no cabeçalho do cartão), como um filtro: depois da busca.
- **Nome acessível obrigatório** (`rotuloAcessivel`: "Ano", "Ano das metas"). Teclado do `Select`:
  setas navegam, Enter escolhe, Esc fecha. Foco visível pelo anel do tema. Sem texto explicativo.
- **Com alteração pendente** na tela (ex.: Metas do portfólio), o seletor fica `desativado`.

| Tela | Primeiro ano com dado | Último ano com dado |
|---|---|---|
| Feriados e folgas | feriado móvel ou pontual mais antigo | o mais recente |
| Metas do portfólio | primeira meta gravada | a última |
| Guias do DAS | primeiro DAS lançado | — |
| Timesheet mensal (pessoa) | primeira hora lançada ou planejada | último mês planejado |
| Alocação · Meu Time | início do projeto mais antigo ou primeira atividade interna | fim do último projeto ou última atividade |
| Portfólio | início do projeto mais antigo | fim do último projeto |

```tsx
const { data: comMeta } = useAnosDasMetas();
const anos = intervaloDeAnos({ primeiroComDado: comMeta?.primeiro, ultimoComDado: comMeta?.ultimo, atual: new Date().getFullYear() });
<SeletorDeAno valor={ano} onChange={setAno} min={anos.min} max={anos.max} rotuloAcessivel="Ano" />
```

## Exemplos

```tsx
// Com gatilho: o botão que já existe vira o gatilho.
<ConfirmarAcao
  titulo={`Excluir “${tarefa.descricao}”?`}
  rotuloConfirmar="Excluir"
  onConfirmar={() => excluir.mutateAsync({ id: tarefa.id })}
  gatilho={<Button variant="ghost" size="icone-sm" aria-label="Excluir tarefa"><Trash2 /></Button>}
/>

// Linha de tabela.
<MenuDaLinha
  rotuloAcessivel={`Mais ações de ${custo.descricao}`}
  itens={[{ rotulo: 'Editar', icone: Pencil, onSelecionar: () => editar(custo) }]}
  perigo={{
    rotulo: 'Excluir',
    icone: Trash2,
    confirmacao: { titulo: `Excluir “${custo.descricao}”?`, rotuloConfirmar: 'Excluir', onConfirmar: () => excluir.mutateAsync(custo.id) },
  }}
/>

// Carregando: spinner no lugar do ícone, rótulo fixo.
<Button carregando={salvar.isPending}><Save />Salvar</Button>
```

## Checklist

- [ ] Um primário por contexto?
- [ ] Destrutivo com `ConfirmarAcao` e botão vermelho? Nenhum `confirm()`?
- [ ] Vermelho e hover por token (`variant="destructive"`), nunca `bg-destructive ... hover:bg-destructive/90`?
- [ ] Tamanho pelo `size` (`sm`, `default`, `icone`, `icone-sm`), sem `h-6`/`h-7` à mão?
- [ ] Carregando com `carregando`, sem trocar o rótulo?
- [ ] Ícone sozinho tem nome acessível?
- [ ] Rótulo conforme a tabela?
- [ ] Ano escolhido pelo `SeletorDeAno`, com `intervaloDeAnos` (do primeiro ano com dado ao atual + 3)?
