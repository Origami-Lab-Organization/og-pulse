# ADR 0058: Configurações em página própria, mínimo para funcionar derivado do dado e super-admin travado

- Status: proposto
- Data: 2026-11-30
- Decisores: Victor Couto (produto); revisão: Italo Castro (tech lead)
- Relacionados: ADR-0027 (capacidade derivada de papel), ADR-0032 (tour e guia de primeiros passos),
  ADR-0036 (configuração financeira com vigência); US-0065, US-0066, US-0067

## Contexto

As configurações da empresa viraram onze telas num grupo do menu lateral, ao lado do trabalho do dia a
dia. Nada mostra ao admin o que falta para a conta funcionar: o guia da ADR-0032 acompanha pessoas,
clientes, projetos e horas, não os parâmetros (encargos, preços, percentuais). Para vender o Pulse a
outras empresas, a conta nova precisa chegar a um estado útil com pouca ação do dono.

Três problemas apareceram no refino de 30/11/2026, sobre o protótipo
https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F:

1. **Onde as configurações moram.** No menu lateral, competem com o uso diário e não têm visão de
   conjunto.
2. **Quando a conta está pronta.** Não existe definição de "configurada o bastante para funcionar".
3. **Quem não pode se trancar fora.** A guarda de último admin (PUL-204,
   `assert_tenant_keeps_profile_admin`) protege só a gestão de perfis. O admin ainda pode tirar de si
   o acesso às configurações, e numa empresa de uma pessoa só isso tranca a conta.

Alternativas consideradas:

- **Manter o grupo no menu e só acrescentar uma tela de progresso.** Resolve 2, não resolve 1, e
  continua misturando parâmetro com operação.
- **Assistente em tela cheia na primeira entrada, com passo atual gravado.** A ADR-0032 já recusou
  isso para o tour: vira prisão, e o passo gravado dessincroniza do dado.
- **Progresso por checklist marcado à mão.** Mente quando o dado é apagado ou criado por outro caminho
  (o mesmo argumento da ADR-0032 §3).

## Decisão

### 1. Configurações é uma página própria, aberta pelo avatar

O grupo sai do menu lateral. A entrada é o menu do avatar, com o número de pendências para quem tem
`configuracao:editar`. A página tem menu próprio, no mesmo componente e comportamento do menu do Pulse
(recolhe para ícones, um grupo aberto por vez), e "Voltar ao Pulse" no topo. Minha conta fica na mesma
página, para todo mundo. Os endereços `/admin/*` levam aos novos.

Cada seção continua exigindo a capacidade que já exigia (ADR-0027). A página não cria capacidade nova.

### 2. "Mínimo para funcionar" é uma lista fechada, e o progresso é derivado do dado

São 11 itens obrigatórios (Minha conta do admin, Empresa, Perfis de acesso, Serviços, Tabela de
preços, Financeiro, Encargos e folha, Centros de custo, Feriados e folgas, Atividades internas,
Lembretes de timesheet) e 2 opcionais (Exceções de acesso, Integrações). A regra de "pronto" de cada
item está na US-0065 e na US-0066.

Como no guia da ADR-0032, **nenhum progresso é gravado**: cada item é avaliado sobre o dado atual. O
item volta a pendente se o dado sumir. A leitura do progresso traz só "existe ou não existe", nunca
valores financeiros, e respeita a RLS do tenant.

A Visão geral é a página inicial das Configurações, em kanban: A configurar, Em andamento (começado,
sem chegar ao pronto) e Pronto, com os opcionais à parte. Quando tudo está pronto, o sinal de
pendência sai do avatar e a Visão geral passa a ser o painel de uso do admin (US-0068), com o kanban a
um clique.

### 3. O que dá para deduzir nasce pronto; o resto o admin decide

A conta nova nasce com perfis, centros de custo, feriados nacionais automáticos (todo ano, inclusive
os móveis), atividades internas e lembretes ligados, e esses itens contam como prontos. O regime
tributário é escolhido pelo admin, porque o Pulse não deve presumir regime. Empresa, o próprio admin
no time, serviços, preços e percentuais dependem do dono.

### 4. Existe exatamente um super-admin, travado no banco

Quem cria a conta é o super-admin: tem todas as capacidades, e nenhuma operação remove o papel ou
capacidades dele. A trava vale no banco (trigger ou policy), não só na tela. Só o próprio super-admin
transfere o papel a outro administrador, numa operação atômica que deixa sempre exatamente um.

### 5. A configuração inicial é um diálogo sobre o Pulse, que grava dado real

Na primeira entrada da conta nova, o super-admin vê um diálogo de quatro passos (empresa, regime, ele
no time, serviços). Cada passo grava o dado e pode ser pulado, menos o da empresa. O diálogo não guarda
"passo atual": o que falta aparece na Visão geral, pela regra do item 2. Ele complementa o tour e o
guia da ADR-0032, que continuam como estão.

## Consequências

- Benefícios:
  - o menu lateral fica só com o trabalho do dia a dia;
  - a conta nova tem uma definição clara de pronta, que o produto pode medir;
  - a empresa de uma pessoa só funciona com o dono contando como o time;
  - ninguém tranca a própria conta.
- Custos:
  - migrations para super-admin, endereço e fuso da empresa, padrões da conta nova, feriados
    automáticos e prazo de exceção;
  - âncoras do tour e do guia (`check:tour`) acompanham o menu novo;
  - os lembretes passam de UTC para o fuso da empresa.
- Riscos:
  - a escolha do super-admin nas contas atuais precisa de regra (decisão pendente na US-0066);
  - se o super-admin sair sem transferir, só o suporte troca;
  - trigger DEFERRED com o autocadastro em várias requisições (o defeito do PUL-256): provar com
    COMMIT real.
- Como reverter:
  - a página nova e o menu voltam por código, sem dado;
  - a trava do super-admin sai por migration que remove o trigger e a coluna;
  - padrões da conta nova valem só para contas novas e não precisam ser desfeitos.

## Evidências

- Protótipo: https://claude.ai/artifact/1xSgZDgBCmveXnoCTWRS7F
- Histórias: US-0065, US-0066, US-0067 (`.harness/prd/stories/`)
- Código atual: `src/components/layout/sidebar-nav.ts`, `src/components/layout/UserMenu.tsx`,
  `src/lib/ownerGuide.ts`, `supabase/functions/register-tenant/index.ts`,
  `supabase/migrations/20260910140000_tenant_base_defaults.sql`,
  `supabase/migrations/20260902170000_capability_last_admin_guard.sql`
