# US-0068 — Painel do admin quando a conta fica pronta

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 30/11/2026, depois do teste da US-0065; protótipo no quadro 4 de
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- **Depende de:** US-0065 (Visão geral em kanban)
- **Relacionadas:** ADR-0030 (analytics: Amplitude depois do login), ADR-0033 (painel de uso entre
  tenants, só da Origami)

## Descrição

**Como** admin de uma empresa com a conta pronta,
**quero** que a Visão geral das Configurações vire um painel de como o time está usando o Pulse,
**para** agir onde a adoção ou o lançamento de horas está falhando, sem montar relatório.

### Contexto

Na US-0065, a Visão geral é um kanban do mínimo para funcionar. Depois de tudo pronto, o kanban perde
a função. O Victor pediu que, a partir daí, a Visão geral mostre o uso da plataforma pelo time da
empresa. Não confundir com o painel `/uso` (ADR-0033), que é da Origami e lê entre empresas: este lê
só a própria empresa.

### Escopo (proposta do protótipo, a confirmar)

- Inclui:
  - a Visão geral passa a ser o painel quando todos os itens obrigatórios estão prontos; volta a ser o
    kanban se algum item voltar a faltar;
  - "Ver itens" mostra o kanban a qualquer momento;
  - indicadores: pessoas ativas (e convites não aceitos), horas lançadas na semana contra as
    esperadas, timesheets enviados na semana, projetos ativos;
  - horas lançadas por semana nas últimas 8 semanas, contra as esperadas;
  - uso por área nos últimos 30 dias (% do time que usou Timesheet, Projetos, Agenda, Pipeline,
    Orçamentos);
  - "Precisa de atenção": quem não lançou horas na semana, convite não aceito, projeto abaixo da meta
    de margem — cada um com a ação no lugar;
  - as últimas alterações de configuração (quem, o quê, quando).
- Não inclui:
  - leitura de outras empresas (fica no `/uso`, ADR-0033);
  - exportar ou agendar relatório.

## Critérios de aceite

Escritos depois das decisões abaixo. Rascunho do principal:

**Cenário 1: o kanban vira painel**

- **Dado** uma conta com todos os itens obrigatórios prontos;
- **Quando** o admin abre Configurações;
- **Então** vê o painel de uso no lugar do kanban;
- **E** "Ver itens" mostra o kanban.

**Cenário 2: volta a faltar**

- **Dado** o painel visível;
- **Quando** um item obrigatório deixa de estar pronto;
- **Então** a Visão geral volta a ser o kanban, com o item em A configurar ou Em andamento.

## Decisões pendentes

- **Indicadores finais:** os do protótipo são proposta. Ficam, saem ou entram outros?
- **Uso por área:** de onde vem. O Pulse não grava acesso por tela; quem tem isso é o Amplitude
  (ADR-0030). Alternativas: ler do Amplitude, ou derivar do dado ("usou Projetos" = lançou ou editou
  algo em projeto nos últimos 30 dias). Muda o que o número significa.
- **Margem no painel:** "projeto abaixo da meta de margem" é dado financeiro. Aparece só para quem tem
  `financeiro:ler`, ou sai do painel?
- **Ações:** o que "Lembrar" faz (mensagem na caixa de entrada, e-mail, os dois) e se "Reenviar
  convite" reaproveita o fluxo de primeiro acesso que existe.
- **Horas esperadas:** jornada de cada pessoa × dias úteis (feriados da empresa), ou outra conta.

## Contexto técnico

- **Comportamento atual:**
  - PROVADO — a Visão geral da US-0065 deriva o estado de contagens `head: true`
    (`src/services/configuracaoMinimaService.ts`);
  - PROVADO — o painel `/uso` lê entre tenants por `public.platform_tenant_usage()` (ADR-0033), só
    para a Origami;
  - NÃO LOCALIZADO — registro de acesso por tela no banco.
- **Restrições:** leitura só do próprio tenant e pela RLS; dado de custo, margem e salário não é
  público (`boundaries.md`); sem texto explicativo na tela.
- **Riscos para investigar:** custo das consultas de horas (agregar no banco em vez de trazer linhas);
  exposição de margem a quem não tem `financeiro:ler`; nomes de pessoas no "Precisa de atenção"
  respeitam o diretório (sem dado sensível).
- **Provas esperadas:** cenários 1 e 2; números batendo com as telas de origem (Timesheets, Projetos);
  admin sem `financeiro:ler` não vê margem.
