# US-0067 — Configuração inicial da conta nova, num diálogo sobre o Pulse

- **Status:** Pronta para desenvolver
- **Tipo:** história
- **Prontidão:** PRONTA COM RESSALVAS
- **Épico:** Configurações do admin e conta nova (ADR-0058), 3 de 3
- **Pedida por / em:** Victor Couto, refino de 30/11/2026, sobre o protótipo
  https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- **Depende de:** US-0065 e US-0066
- **Relacionadas:** ADR-0032 (tour e guia), ADR-0058

## Descrição

**Como** dono que acabou de criar a conta,
**quero** responder poucas perguntas logo na primeira entrada,
**para** a empresa ficar quase pronta sem eu procurar cada parâmetro.

### Contexto

Depois do cadastro, o dono cai num produto vazio. O tour apresenta as telas e o guia acompanha os
primeiros dados (ADR-0032), mas ninguém pede os parâmetros da empresa. Esta história cria um diálogo
curto sobre o próprio Pulse, cujos passos gravam dado real.

### Escopo

- Inclui:
  - diálogo na primeira entrada do super-admin de uma conta nova, sobre o Pulse;
  - quatro passos: **empresa** (CNPJ e dados da Receita, fuso, logo), **regime tributário**,
    **você no time** (o próprio cadastro e convites opcionais) e **o que vocês vendem** (serviços
    sugeridos pela atividade da Receita, com forma de cobrança);
  - todo passo pode ser pulado, menos o da empresa;
  - fechar a qualquer momento, sem perder o que já foi gravado;
  - ao final, o resumo do que ficou pronto e do que falta, com caminho para as Configurações.
- Não inclui:
  - Tabela de preços e percentuais do Financeiro (ficam como pendências na Visão geral);
  - mudar o tour ou o guia da ADR-0032.

## Critérios de aceite

**Cenário 1: abre uma vez, para o dono da conta nova**

- **Dado** o super-admin de uma conta recém-criada;
- **Quando** entra no Pulse pela primeira vez;
- **Então** o diálogo abre sobre o Pulse;
- **E** não abre para outras pessoas nem em contas que já existiam.

**Cenário 2: empresa pelo CNPJ**

- **Dado** o passo da empresa;
- **Quando** o dono busca o CNPJ;
- **Então** razão social, nome fantasia e endereço aparecem preenchidos;
- **E** "Confirmar" grava e avança.

**Cenário 3: cada passo grava**

- **Dado** qualquer passo concluído;
- **Então** o dado já aparece nas Configurações e conta para o mínimo, mesmo que o diálogo seja
  fechado depois.

**Cenário 4: pular**

- **Dado** os passos de regime, time e serviços;
- **Quando** o dono pula;
- **Então** o item correspondente fica pendente na Visão geral.

**Cenário 5: resumo**

- **Dado** o último passo;
- **Quando** o dono conclui;
- **Então** vê o que ficou pronto e o que falta, com "Ir para o Pulse" e "Terminar nas configurações".

**Cenário 6: fechar e voltar**

- **Dado** o diálogo aberto;
- **Quando** o dono fecha;
- **Então** o diálogo não reabre sozinho;
- **E** as pendências continuam no avatar e na Visão geral.

## Decisões pendentes

- Se o tour da ADR-0032 abre antes ou depois do diálogo na primeira entrada.

## Hipóteses para validar

- A sugestão de serviços pela atividade da Receita (CNAE) usa uma tabela de correspondência que ainda
  não existe; sem correspondência, o passo mostra só o campo "Outro serviço".

## Contexto técnico

- **Objetivo observável:** conta nova com empresa, regime, admin no time e serviços gravados na
  primeira entrada.
- **Comportamento atual:** PROVADO — `register-tenant` pede nome e CNPJ no cadastro
  (`supabase/functions/register-tenant/index.ts`); PROVADO — consulta de CNPJ pela BrasilAPI existe
  (`.harness/integrations/brasilapi-cnpj.md`); PROVADO — tour e guia em `src/components/onboarding/`.
- **Restrições e padrões aplicáveis:** estado de onboarding em consulta separada, com falha tolerada
  (ADR-0032 §5); sem texto explicativo na tela; acessibilidade de diálogo (foco preso, Esc fecha).
- **Riscos para investigar:** o diálogo não pode abrir por cima de quem só trabalha; erro na leitura do
  estado vira "já visto" (ADR-0032).
- **Provas esperadas:** cenários 1 a 6.
- **Fora do escopo:** preços e percentuais; tour.
