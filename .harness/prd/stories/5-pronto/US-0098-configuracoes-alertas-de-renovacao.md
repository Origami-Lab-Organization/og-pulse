# US-0098 — Alertas de renovação configurados pelo admin

- **Status:** Pronto (conferido pelo Victor na 8080 em 05/12/2026)
- **Tipo:** história
- **Prontidão:** PRONTA
- **Módulo:** Configuração do admin (alerta usado em Projetos)
- **Pipe:** Projetos (e Governo e Fomento, quando o admin ligar)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Prioridade:** 1
- **Pedida por / em:** Victor Couto, 04/12/2026
- **Aprovada por / em:** Victor Couto, 05/12/2026
- **Relacionadas:** US-0043 (encerramento com renovação), US-0073 (alertas configuráveis), US-0047
  (catálogo de serviços), ADR-0027, ADR-0058

## Descrição

**Como** admin,
**quero** escolher em Configurações → Alertas as linhas de serviço e os serviços que têm alerta de
renovação e com quantos dias de antecedência ele sai,
**para** que cada tipo de contrato comece a conversa de renovação no tempo certo.

### Contexto

- Hoje (US-0043) o prazo é fixo no código: 45 dias antes da data de fim. Vale para todo projeto de
  cliente com data de fim fora das linhas marcadas Governo e Fomento; contínuo, interno e produto
  interno ficam fora.
- O alerta hoje é só a pendência no sino do card ("Decidir a renovação: o projeto termina em…") e o
  bloco "Este projeto vai ter continuidade?" na Visão Geral. Ninguém recebe notificação.
- Configurações → Alertas (US-0073) já reúne os avisos da conta, com ligado, horário no fuso da
  empresa e quem recebe.
- Na Origami (04/12/2026) há 10 projetos em andamento; 4 deles caem na regra de hoje.

### Escopo

- **Inclui:**
  - em Configurações → Alertas, a regra de renovação por linha de serviço (ligada ou não, com o
    prazo em dias) e, dentro dela, o serviço que segue a linha ou tem regra própria (ligado com
    outro prazo, ou desligado);
  - o prazo da regra passa a decidir quando o projeto entra na janela da renovação: a pendência no
    card, o bloco na Visão Geral e a decisão no banco;
  - o aviso "Renovação do projeto" na tabela de avisos automáticos: ligado, horário e quem recebe (o
    GP do projeto, que pode ser desligado, e perfis a mais);
  - a notificação no sino, uma vez por projeto, no dia em que ele entra no prazo.
- **Não inclui:**
  - os entregáveis de encerramento, que continuam só na linha Projetos (US-0043);
  - o projeto contínuo, que renova pela data de renovação, e o projeto interno e o produto interno;
  - mais de um aviso por regra;
  - e-mail ou Teams.

## Critérios de aceite

**Cenário 1: a conta nasce igual a hoje**

- **Dado** uma conta que nunca mexeu na regra de renovação;
- **Quando** a história entra no ar;
- **Então** as linhas marcadas Projetos ficam ligadas com 45 dias, e Governo e Fomento desligadas;
- **E** todo projeto entra na janela no mesmo dia em que entraria antes;
- **E** o projeto sem serviço do catálogo, ou com serviço antigo, segue os 45 dias.

**Cenário 2: prazo da linha**

- **Dado** a linha Projetos com 60 dias;
- **Quando** faltam 60 dias para a data de fim de um projeto dela;
- **Então** o card ganha a pendência "Decidir a renovação" e a Visão Geral mostra o bloco da
  continuidade.

**Cenário 3: o serviço por cima da linha**

- **Dado** a linha Projetos com 45 dias e o serviço Dev. de Software com 90 dias;
- **Quando** faltam 90 dias para o fim de um projeto de Dev. de Software;
- **Então** ele entra na janela; um projeto de outro serviço da linha entra aos 45.

**Cenário 4: serviço desligado**

- **Dado** a linha ligada e um serviço dela desligado;
- **Então** o projeto desse serviço não tem pendência, bloco nem notificação de renovação;
- **E** o banco recusa decidir a renovação dele.

**Cenário 5: ligar Governo ou Fomento**

- **Dado** o admin liga a linha Fomento com 30 dias;
- **Quando** faltam 30 dias para o fim de um projeto dela;
- **Então** ele ganha a pendência, o bloco e a decisão de renovação;
- **E** não ganha os entregáveis de encerramento, que seguem só na linha Projetos.

**Cenário 6: a notificação**

- **Dado** o aviso "Renovação do projeto" ligado às 08:00 com o GP do projeto;
- **Quando** um projeto entra no prazo;
- **Então** o GP recebe no sino, às 08:00 no fuso da empresa, uma notificação com o projeto e a data
  de fim, que abre o projeto;
- **E** ela sai uma vez só por projeto, mesmo com o projeto vários dias no prazo.

**Cenário 7: quem recebe e desligar**

- **Dado** o aviso com o GP desligado e o perfil Comercial ligado;
- **Então** a notificação vai para as pessoas ativas com o perfil Comercial, e não para o GP;
- **Dado** o aviso desligado;
- **Então** ninguém recebe notificação, e a pendência e o bloco continuam.

**Cenário 8: sem notificação de quem já decidiu**

- **Dado** um projeto com a renovação já decidida, concluído ou cancelado;
- **Então** ele não recebe notificação de renovação.

**Cenário 9: prazo maior no meio do caminho**

- **Dado** a linha com 45 dias, mudada para 90;
- **Então** os projetos que passam a estar no prazo entram na janela na hora e recebem a notificação
  na próxima rodada do aviso; os que já tinham recebido não recebem de novo.

**Cenário 10: na subida, sem enxurrada**

- **Dado** os projetos que já estão no prazo quando a história entra no ar;
- **Então** eles continuam com a pendência e o bloco, mas não recebem notificação retroativa.

**Cenário 11: quem configura**

- **Dado** uma pessoa sem `configuracao:editar`;
- **Então** ela não vê a regra nem consegue gravá-la pela API.

## Decisões (Victor Couto)

1. (04/12/2026) O alerta de renovação vai para a configuração do admin, com as linhas de serviço, os
   serviços e a antecedência do aviso.
2. (04/12/2026) O admin liga em qualquer linha e serviço, inclusive Governo e Fomento. Ligar vale
   para o aviso e a decisão de renovação; os entregáveis de encerramento seguem só na linha Projetos.
3. (04/12/2026) Além da pendência no card, sai notificação no sino, uma vez por projeto, no dia em
   que ele entra no prazo. O aviso entra na tabela de Alertas, com ligado, horário e quem recebe (o
   GP do projeto e perfis a mais).
4. (04/12/2026) Um prazo por regra; o serviço pode ter prazo próprio, que vale por cima do da linha.
5. (04/12/2026) A configuração nasce igual a hoje: linhas de Projetos ligadas com 45 dias, Governo e
   Fomento desligadas; projeto sem serviço do catálogo segue os 45 dias.
6. (05/12/2026, ao conferir) A tela de Alertas fica em três abas: Timesheet, Avisos automáticos e
   Prazo da renovação, como Perfis de acesso e Atividades internas.

## Pontos em aberto

### Decisões pendentes

- Nenhuma.

### Hipóteses para validar

- Nenhuma.

### Provocações para produto

- Na subida, os projetos que já estão no prazo não recebem notificação retroativa (cenário 10), para
  não chegar uma enxurrada de avisos no primeiro dia. Se preferir avisar todos uma vez, é só dizer.

## Contexto técnico

- **Comportamento atual:** PROVADO em 04/12/2026.
  - O prazo está em `JANELA_DA_RENOVACAO_DIAS` (`src/lib/encerramento.constants.ts`), usado por
    `naJanelaDaRenovacao` e `pendenciasDeEncerramento` (`src/lib/encerramento.ts`).
  - O banco não confere o prazo; `decidir_renovacao` confere só
    `projeto_no_encerramento_com_renovacao`, que também decide os entregáveis e a conclusão
    (20261203110000, 20261203112000, 20261203200000 e seguintes).
  - Os avisos da conta ficam em `alertas_da_conta` e `alertas_rodados` (20261202100000), rodados
    por função SQL com `pg_cron` no fuso da conta (US-0073).
- **Superfície:**
  - migration: a tabela da regra por linha e por serviço (tenant, linha ou serviço, ligada, dias),
    com RLS (ler: pessoas da conta, porque o card e a Visão Geral precisam do prazo; gravar: só
    `configuracao:editar`), a carga igual a hoje, uma função que diz o prazo do projeto (ou nenhum)
    e uma regra de renovação separada da regra dos entregáveis;
  - `decidir_renovacao` passa a usar a regra de renovação; os entregáveis e a conclusão continuam
    com `projeto_no_encerramento_com_renovacao`;
  - o aviso "Renovação do projeto" em `alertas_da_conta`, com a função SQL do `pg_cron` e o
    registro de quem já foi avisado;
  - a tela: um cartão de renovação em Configurações → Alertas e uma linha na tabela de avisos;
  - o front lê o prazo do projeto no lugar da constante (card, Visão Geral e pendências).
- **Restrições:**
  - definers com `search_path=''`, guarda de tenant (ADR-0021) e capacidade conferida dentro;
  - a mesma regra no app e no banco;
  - capacidade: `configuracao:editar`, já existente (linha na `capability-matrix.md`);
  - expandir e contrair (ADR-0026): o front de hoje continua funcionando com o banco novo;
  - sem texto explicativo na tela; tokens do tema; complexidade ≤ 7.
- **Provas esperadas:**
  - ensaio em produção, em BEGIN…ROLLBACK, como `authenticated`: carga igual a hoje (mesmos
    projetos na janela), serviço por cima da linha, desligado, Governo e Fomento sem entregáveis,
    notificação uma vez, quem recebe, recusa sem a capacidade, rollback;
  - testes da regra no app e da tela;
  - e2e do admin configurando.

## Implementação

> Preenchido ao implantar. Todo cenário aponta para a prova.

- **Banco:** `supabase/migrations/20261205100000_alertas_de_renovacao.sql` (rollback em
  `supabase/rollback/`).
  - Tabela `regras_de_renovacao`: uma linha por linha de serviço ou por serviço, com ligada e dias
    (1 a 365). RLS: ler = pessoas da conta; gravar = `configuracao:editar`, com a linha ou o serviço
    da mesma conta.
  - Sem regra gravada vale o padrão, como em `alertas_da_conta`: Projetos 45 dias, Governo e Fomento
    desligadas. Por isso a conta de hoje e a conta nova nascem iguais a hoje, sem carga de dados.
  - O prazo é calculado por `prazo_da_renovacao_do_servico` e `prazo_da_renovacao`. Projeto sem
    serviço do catálogo, ou com a chave antiga, fica com 45 dias.
  - `projetos_no_prazo_da_renovacao` lista os projetos no prazo, e `exigir_janela_da_renovacao` é a
    regra de renovação, separada da regra dos entregáveis. `decidir_renovacao` passou a usá-la e
    recusa com PU001 fora da janela, sem prazo ou fora do andamento.
  - `projeto_no_encerramento_com_renovacao` continua valendo para os entregáveis e a conclusão.
  - O aviso `renovacao_do_projeto` entra em `alertas_da_conta` e roda pelo `pg_cron` de
    `enviar_alertas_da_conta`, por meio de `avisar_renovacao_dos_projetos`.
  - `renovacoes_avisadas` registra quem já foi avisado. Na subida, os projetos que já estão no
    prazo entram marcados como `na_subida`.
- **Front:**
  - a regra fica em `src/lib/renovacao.ts`, espelho de `prazo_da_renovacao_do_servico`;
  - os dados chegam por `src/services/regrasDeRenovacaoService.ts` e
    `src/hooks/useRegrasDeRenovacao.ts`;
  - o prazo da renovação está em `src/components/configuracoes/alertas/CartaoDeRenovacao.tsx`;
  - as três abas (decisão 6) estão em `src/components/configuracoes/alertas/AbasDosAlertas.tsx`. A
    aba mora na URL (`?aba=avisos`, `?aba=renovacao`), o Salvar fica na linha das abas e, com
    alteração não salva, as outras abas travam. Provas: vitest `configuracoes.alertas` ("Alertas em
    três abas") e os e2e `alertas-de-renovacao` e `configuracoes-acoes`;
  - o aviso "Renovação do projeto" entra na tabela de Alertas;
  - o card do Portfólio, as pendências e o bloco da Visão Geral leem o prazo da regra
    (`src/lib/encerramento.ts`, `useSituacaoDoEncerramento`).
- **Ensaio em produção:** `supabase/tests/us-0098-alertas-de-renovacao.sql`, rodado em
  BEGIN…ROLLBACK, com as provas como `authenticated`. Resultado: 27/27 ok em 05/12/2026.

| Cenário | Prova (teste ou evidência) |
|---|---|
| 1 | Ensaio t01–t03: todo projeto abre a janela no mesmo dia que hoje, em todas as contas; nenhuma regra gravada. Ensaio t04: o aviso nasce às 08:00 para o GP. Vitest `us-0098.renovacao` (padrão, sem serviço, chave antiga). Vitest `configuracoes.alertas` e e2e `alertas-de-renovacao` (a tela abre com Projetos 45, Governo e Fomento desligadas). |
| 2 | Ensaio t06 (linha Projetos com 60 dias). Vitest `us-0098.renovacao` (prazo da linha nas pendências). |
| 3 | Ensaio t07, t08 e t12 (serviço com 90 por cima da linha de 45). Vitest `us-0098.renovacao`, `encerramento.telas` (bloco aos 80 dias com prazo de 90) e `configuracoes.alertas`, mais o e2e (serviço "Próprio" com 90 dias). |
| 4 | Ensaio t09: o banco recusa decidir com o serviço desligado. Ensaio t13: nenhuma notificação. Vitest `us-0098.renovacao` (sem pendência). E2e: serviço "Desligado" gravado. |
| 5 | Ensaio t10 e t11: com Fomento ligado com 30 dias, decide e conclui sem entregáveis. Vitest `encerramento.telas` (Fomento com 30: bloco sem entregáveis). E2e: Fomento ligado com 30 dias. |
| 6 | Ensaio t13: P1, P4 e P5 avisados uma vez, só ao GP. Ensaio t13b: título, data de fim e link do projeto. Ensaio t14: rodar de novo não avisa outra vez. |
| 7 | Ensaio t15: com o GP desligado e um perfil ligado, vai para as pessoas ativas do perfil. Ensaio t16: aviso desligado, ninguém recebe e a pendência continua. Ensaio t17: religado, avisa. |
| 8 | Ensaio t13: nada para projeto decidido (P3, P6, P10), concluído (P7) ou cancelado (P8). |
| 9 | Ensaio t18: a linha mudada para 90 avisa na rodada seguinte; P1 não recebe de novo. |
| 10 | Ensaio t05: na subida, os projetos no prazo ficam marcados e rodar o aviso não notifica ninguém. |
| 11 | Ensaio t19 e t20: sem `configuracao:editar`, gravar, alterar e apagar não pegam nada. Ensaio t21–t24: nada cruza contas; anon não lê; as funções internas e `renovacoes_avisadas` ficam fechadas à API. A tela de Alertas exige `configuracao:editar` (rota e menu). A leitura pela API fica aberta às pessoas da conta, porque o card e a Visão Geral precisam do prazo (Contexto técnico). |
| Rollback | Ensaio t25. |
