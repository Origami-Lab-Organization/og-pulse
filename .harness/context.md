# Contexto do Projeto

## Projeto

- Nome: og-pulse
- Objetivo: plataforma operacional para gestao de CRM, projetos, pessoas, timesheets, reembolsos, orcamentos, portfolio, estrategia e analytics executivos.
- Estado: codigo legado/evolutivo ja existente.
- Origem: projeto React/Vite criado a partir de base Lovable, com backend Supabase.

## Stack

- Linguagem principal: TypeScript.
- Frontend: React 18, Vite, React Router, TanStack Query, Tailwind CSS, shadcn/ui e Radix UI.
- Backend: Supabase Postgres, Auth, RLS, Edge Functions em Deno/TypeScript.
- Testes: Vitest, Testing Library, jsdom e Playwright disponivel.
- Build: npm scripts (`build`, `lint`, `test`) com Vite e ESLint.

## Produto

Mapa de modulos e pipes (Victor Couto, 03/12/2026; detalhe em `prd/README.md`, Visao). O Pulse
serve a Origami e e vendido a outras empresas; toda historia segue este mapa:

- Modulos: Comercial (vender), Projetos (executar o vendido), Fomento (fomento para clientes e
  editais da propria empresa), Governo (editais de governo e execucao), Pessoas, Financeiro,
  Contabil, Estrategia (OKRs da empresa e das linhas de servico), Minha area (horas, ponto,
  reembolso, ferias, holerite da propria pessoa) e Configuracao do admin.
- Modulos de negocio: Comercial, Projetos, Fomento, Governo. Areas de suporte (Pessoas, Financeiro,
  Contabil, Estrategia) sao da empresa como um todo, nao de cada modulo.
- Analises: cada modulo de negocio tem as suas; as areas de suporte olham a empresa inteira; uma
  area a parte mostra a empresa como um todo.
- A encaixar: produtos e projetos internos (modulo, lancamento de horas, centro de custo correto),
  no epico "Projetos e produtos internos".
- Venda por modulo no futuro (arquitetura modular); por ora, so o uso da Origami.
- Pipes: Projetos = Comercial -> Projetos; Fomento para clientes = Comercial -> Fomento; Fomento da
  propria empresa = pipe proprio dentro do Fomento; Governo = so Governo (nao passa pelo Comercial).

O sistema concentra operacoes internas de uma consultoria/empresa de servicos:

- CRM e pipeline comercial.
- Clientes, fornecedores, servicos e precificacao.
- Projetos, portfolio, alocacao e receitas.
- Orcamentos, versoes e margem.
- Pessoas, beneficios, ferramentas, desligamentos e custos.
- Timesheets, aprovacao, lembretes e alertas.
- Reembolsos e notificacoes.
- OKRs, iniciativas e estrategia.
- Analytics financeiros, comerciais, operacionais e executivos.

## Time

- Tamanho do time: nao informado.
- Senioridade: assumir time misto e escrever solucoes claras para manutencao por pessoas junior/pleno/senior.
- Tech Lead: nao informado.

## Cliente e Dominio

- Cliente: Origami Lab / operacao interna, a confirmar.
- Segmento: servicos profissionais, consultoria, tecnologia e gestao operacional.
- Dados sensiveis: dados pessoais de colaboradores, dados financeiros, custos, margem, contratos, clientes, reembolsos e informacoes comerciais.

## Cloud e Compliance

- Cloud provider: Supabase Cloud, a confirmar.
- Compliance esperado: LGPD como baseline. GDPR/SOC2 somente quando explicitamente exigido.
- Restricoes conhecidas: preservar isolamento multi-tenant, politicas RLS e historico financeiro/auditavel.

## Premissas de INIT

Este contexto foi inferido do repositorio porque o discovery humano ainda nao foi preenchido. Ao receber novas respostas do time, atualizar estes artefatos antes de criar novas regras de produto.
