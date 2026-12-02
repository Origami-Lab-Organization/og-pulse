---
sources:
  - src/main.tsx
  - src/landing-main.tsx
  - src/lib/analytics.ts
  - src/lib/session.ts
  - src/App.tsx
  - src/contexts/AuthContext.tsx
  - src/integrations/supabase/client.ts
  - src/integrations/microsoft/msalClient.ts
  - src/microsoftAuthBridge.ts
  - src/sw.ts
  - public/push-sw.js
  - src/lib/webPush.ts
  - src/components/pwa/PushNavigationListener.tsx
  - src/lib/pwa.ts
  - src/components/auth/ProtectedRoute.tsx
  - src/components/auth/RoleProtectedRoute.tsx
  - src/hooks/useClients.ts
  - src/services/clientService.ts
  - src/components/prospeccao/clientes/ListaDeClientes.tsx
  - supabase/functions/microsoft-sso/index.ts
  - vite.config.ts
  - package.json
  - index.html
  - app.html
  - vercel.json
  - src/components/auth/RootEntry.tsx
  - src/pages/LandingPage.tsx
  - src/landing/content.ts
  - src/landing/prerender-entry.tsx
  - src/landing/chrome.tsx
  - src/landing/pages.ts
  - src/landing/pages-guias.ts
  - src/landing/pages-artigos.ts
  - src/landing/pages-personas.ts
  - src/landing/slugs.ts
  - src/landing/ContentPage.tsx
  - src/pages/PublicContent.tsx
  - src/pages/PublicGuides.tsx
  - src/pages/NotFound.tsx
  - scripts/prerender-landing.mjs
  - scripts/check-app-routes.mjs
---

# Arquitetura — Visão Geral

> Doc derivada do código em 2026-08-11. Regenerar quando as fontes do
> frontmatter mudarem (drift-check do Stop, ADR-037).

## Stack

- **Frontend:** React 18 + Vite + TypeScript, React Router, TanStack Query,
  Tailwind CSS, shadcn/ui (Radix). Origem Lovable (`package.json`).
- **Backend:** Supabase — Postgres com RLS, Auth, Edge Functions (Deno).
  Cliente único criado em `src/integrations/supabase/client.ts:11-17`
  (`VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`, sessão persistida
  em localStorage com auto-refresh).
- **Analytics:** Amplitude em dois modos (`src/lib/analytics.ts`). **Vitrine**, para quem
  não está logado (`startVisitorAnalytics` em `src/main.tsx`, só sem sessão guardada):
  instância própria sem cookie, sem IP e sem replay, só páginas vistas e atribuição.
  **Produto**, só com funcionário ativo (`AuthContext.applyEmployeeResult` →
  `startProductAnalytics`): autocapture completo e session replay, herdando o device id da
  vitrine; `setOptOut(true)` no `signOut`. PUL-239, ADR-0030.
- **PWA:** service worker próprio (`injectManifest`, `vite.config.ts:23-46`),
  registrado **somente em viewport mobile** (`src/main.tsx:7-9`). O push tem service worker
  separado (`public/push-sw.js`, escopo `/push/`), registrado em qualquer aparelho só quando a
  pessoa ativa as notificações no Meu Kanban (ADR-0050).

## Composição da aplicação (bootstrap)

Ordem dos providers em `src/App.tsx:104-114`, de fora para dentro:

```
QueryClientProvider (staleTime 2min, App.tsx:78-80)
└─ ThemeProvider (default light)
   └─ AuthProvider            ← fora do Router
      └─ TooltipProvider + Toaster/Sonner
         └─ BrowserRouter
            └─ OnboardingProvider
               └─ InstallPwaBanner + PushNavigationListener + PwaRouteGuard
                  └─ <Routes> (App.tsx:109-462)
```

## Módulos e rotas

Dois guards de rota: `ProtectedRoute` (`src/components/auth/ProtectedRoute.tsx`; desde 09/09 também manda e-mail não confirmado para `/confirme-seu-email` e teste expirado para `/teste-encerrado`, ver ADR-0028)
e `RoleProtectedRoute` com flags `requireManager` / `requireAdmin` / `requireRH`
(`src/components/auth/RoleProtectedRoute.tsx:13`).

| Módulo | Rotas principais | Guard | Fonte (App.tsx) |
|---|---|---|---|
| Público | `/` (landing, para quem não tem sessão), `/login`, `/esqueci-minha-senha`, `/reset-password`, `/trabalhe-conosco/:tenantId`; `/landing` redireciona para `/`; `/register` é o autocadastro (PUL-227); `/boas-vindas` e `/confirme-seu-email` confirmam o e-mail; `/teste-encerrado` recebe tenant com teste vencido; `/termos` e `/privacidade` são páginas públicas pré-renderizadas (PUL-240); `/:slug` → `PublicContent` resolve as páginas de conteúdo de `src/landing/pages.ts` (`/o-que-e-psa`, `/controle-de-margem-por-projeto`, `/software-de-gestao-para-consultorias`, `/custo-hora-de-funcionario`, PUL-242) e cai em `NotFound` para slug desconhecido; rota `*` → `NotFound` (mesma página que a Vercel serve como `404.html`) | — | 110-124, 455-470 |
| Cabeçalho | `AppHeader` em toda tela do app (21/10/2026, ADR-0051): sino com as notificações não lidas e painel de notas; no celular, também o botão do menu | Protected; notas por `nota:usar` | — |
| Home | `/` → RootEntry (`src/components/auth/RootEntry.tsx:25-37`): sem sessão → `LandingPage` (a mesma já pré-renderizada no HTML); com sessão → HomeRedirect → `/dashboard` para todo mundo (o dashboard do admin saiu em 21/10/2026; `/admin-dashboard` redireciona para `/dashboard`) | — (decide pela sessão) | 140 |
| Pessoal | `/inbox`, `/minha-agenda` e `/meus-emails` (os dois no menu para todos desde 21/10/2026, agrupados com o Timesheet e o Meu Kanban em "Meu Espaço", que abre aberto por padrão; do e-mail se salva no projeto, ADR-0047; a entrega é anunciada pelas novidades do produto, ADR-0048), `/my-timesheet`, `/minhas-ferias`, `/my-kanban`, `/my-projects` | Protected | 153-158, 167, 450-452 |
| Jornada (ponto) | `/jornada`, `/jornada/configuracoes`, `/jornada/aprovacoes`, `/jornada/relatorios`, `/jornada/auditoria` | Protected / Admin / RH | 176, 184, 192, 200, 208 |
| GPO | `/gpo`, `/gpo/:id`, `/gpo/:id/apresentar` | Manager | sem rota `path` correspondente no App.tsx atual (busca por "gpo": —); ver Divergências |
| Pessoas / RH | `/employees*`, `/rh/desligamentos`, `/rh/candidatos`, `/rh/vagas`, `/rh/ferias`, `/rh/ferramentas-beneficios` | Manager (benefícios: Admin) | 217, 225, 233, 435, 443, 453-454, 458-459 |
| Clientes / Fornecedores | Carteira na aba Clientes de `/comercial/empresas` (US-0049, ADR-0056; `cliente:ler` ou `prospeccao:ler`); `/clients` e `/clients/new` redirecionam para ela; ficha `/clients/:id` (`cliente:ler` ou `prospeccao:ler`) e edição `/clients/:id/edit` (`prospeccao:editar`); `/suppliers` | Capacidade | 269-286, 434, 288 |
| Projetos | `/projetos` (Portfolio), `/projetos/produtos` (Produtos internos, `produto:ler` — ADR-0049), `/projects/:id` (aba E-mails com `?tab=emails`, `email-projeto:ler` — ADR-0047) | Manager / **apenas Protected** | 282, 290, 307, 315, 323 |
| Análises | `/analises/meu-time`, `/analises/alocacoes*`, `/analises/financeiro`, `/analises/folha-pagamento`, `/analises/custo-hora` | Manager (folha e custo-hora: Admin) | 299, 331, 339, 347, 355, 395-397 |
| Comercial | `/comercial/prospeccao` (Prospecção, pipeline frio — `prospeccao:ler`), `/comercial/empresas` (Empresas: Base, Em qualificação e Clientes — `prospeccao:ler` ou `cliente:ler`, US-0049), `/comercial/empresas/:cnpj` (página da empresa, que substitui a gaveta da Base, o modal da empresa no Pipeline e a abertura pela Qualificação — `prospeccao:ler`, US-0053), `/comercial/contatos` (Contatos, a pessoa separada do card — `prospeccao:ler`, 01/10/2026, ADR-0045), `/comercial/metricas` (`prospeccao:ler`), `/comercial/servicos*` (redirect para `/configuracoes/servicos`), `/budgets/new`, `/budgets/:id*` | Capacidade (`RoleProtectedRoute requireCapability`) | 422, 430, 435, 444, 453-454, 468, 476, 484 |
| Estratégia | `/estrategia` | Manager | 457 |
| Financeiro | `/financeiro/conciliacao` (Conciliação com o Conta Azul — ADR-0044, parte 3); `/financeiro/impostos` (alíquota dos orçamentos e DAS do mês, só Simples Nacional — US-0072; `financeiro:ler`, lança com `financeiro:editar`); `/financeiro` redireciona | Capacidade (`conciliacao:receber` ou `conciliacao:pagar`; hoje só Admin) | — |
| Configurações | `/configuracoes` (Visão geral: o mínimo para a conta funcionar — `configuracao:editar`), `/configuracoes/minha-conta` (todo autenticado), `/configuracoes/empresa` (dados da empresa, fuso e logo — `configuracao:editar`, US-0066), `/configuracoes/impostos` (Tributação: primeira alíquota obrigatória, alíquota em uso e curva de alíquota e valor do DAS — `configuracao:editar`, US-0072), `/configuracoes/{perfis,excecoes,servicos,precos,financeiro,encargos,centros-de-custo,feriados,atividades,integracoes}` (mesma capacidade de antes; em `/configuracoes/perfis` a visão vem da URL — Pessoas por padrão, `?perfil=<id>` filtra Pessoas por perfil e `?aba=capacidades` abre a matriz, para o "N pessoas" da matriz levar à lista filtrada e o voltar do navegador respeitar a aba — US-0075), `/configuracoes/alertas` (lembretes de timesheet e o mapa dos outros avisos automáticos — `configuracao:editar`; `/configuracoes/lembretes` redireciona); `/admin/*` redireciona; `/admin/integracoes/conta-azul/retorno` fica (URL de retorno do OAuth do Conta Azul — ADR-0044). Menu próprio pelo `AppLayout` quando a rota começa com `/configuracoes` (US-0065, ADR-0058) | Capacidade por tela; Minha conta: Protected | — |

Redirects de compatibilidade: `/pipeline`, `/pipeline/archived`, `/crm`,
`/crm/archived`, `/budgets` e `/comercial` → `/comercial/prospeccao`;
`/analises/comercial` → `/comercial/prospeccao?aba=metricas` (Oportunidades
absorvidas pela Prospecção, ADR-0040); `/portfolio`→`/projetos`,
`/analytics`→`/analises/financeiro`, entre outros. A Prospecção aceita
`?contato=<id>` para abrir a ficha de um contato.

**Guard PWA:** em modo standalone só `/my-timesheet` e `/my-kanban` são
permitidas; o resto redireciona para `/my-timesheet`
(`src/lib/pwa.ts:1,16`, `src/components/pwa/PwaRouteGuard.tsx:10-16`).

## Entradas HTML e build (vitrine × app)

Três entradas HTML em `vite.config.ts` (`build.rollupOptions.input`):

| Entrada | Papel | Indexável | Quem serve |
|---|---|---|---|
| `index.html` | Home pública (landing) e **molde** das outras páginas públicas. `npm run build` = `check-app-routes` → `vite build` → `scripts/prerender-landing.mjs`. O prerender compila `src/landing/prerender-entry.tsx` em modo `prerender` (sem PWA nem tagger), renderiza cada rota de `PUBLIC_ROUTES` com `StaticRouter` e injeta `<head>` e corpo entre os marcadores do `index.html` compilado: `/` em `dist/index.html`, `/termos` em `dist/termos/index.html`, `/privacidade` em `dist/privacidade/index.html`, e a 404 em `dist/404.html`. Gera `sitemap.xml` (só rotas `indexable`) e `llms.txt`; valida o JSON-LD da home e exige `<main>` e `<h1>` em toda página, falhando o build se faltar algo | home sim; termos e privacidade `noindex` até o texto completo existir (chave `indexable` em `content.ts`) | Vercel, pelo filesystem (`trailingSlash: false`: `/termos/` → 308 `/termos`) |
| `app.html` | Shell da área logada, `<meta name="robots" content="noindex, nofollow">` | não | Vercel: `vercel.json` reescreve para `/app.html` **só** os segmentos de rota de topo do `App.tsx` (`/:segment(admin\|dashboard\|…)` e `/:segment(...)/:rest*`); caminho fora da lista cai em `dist/404.html` com **status 404** (PUL-240). `scripts/check-app-routes.mjs` roda antes do `vite build` e falha se alguma rota do `App.tsx` não estiver na lista |
| `dist/404.html` | Página 404 (`src/pages/NotFound.tsx`, tsuru em `src/landing/OrigamiCrane.tsx`), gerada pelo prerender | não | Vercel, para qualquer caminho sem arquivo nem rewrite |
| `microsoft-auth.html` | Retorno do OAuth Microsoft (ver SSO) | não | filesystem |

`vercel.json` também redireciona (308, permanente) qualquer caminho pedido pelo host `og-pulse.vercel.app` para `https://origamipulse.com.br`, porque esse host servia a home inteira sem `noindex` (PUL-231). A escolha apex × `www` é configuração de domínio no painel da Vercel, não do repositório.

`src/landing/content.ts` é a fonte única de copy, SEO, JSON-LD, `llms.txt`,
`sitemap.xml`, texto da 404 e dos documentos legais (`PUBLIC_ROUTES`: home e páginas de
conteúdo indexáveis; termos e privacidade `noindex`; `NOT_FOUND_ROUTE`). Identidade e
oferta (`SITE`, `TRIAL`) moram em `src/landing/site.ts`. As páginas de conteúdo (SEO/GEO,
PUL-242) são dados em `src/landing/pages.ts`, `pages-guias.ts` (problema e definição) e
`pages-personas.ts` (persona), com slugs em `slugs.ts` (`CONTENT_PAGES`: lead com resposta
direta, seções, tabelas, FAQ, relacionadas), renderizados por `src/landing/ContentPage.tsx`;
a lista alimenta sozinha o sitemap (20 URLs), o hub `/guias` (`PublicGuides`, índice de todas
elas), o `llms.txt` (seção "Páginas de conteúdo"), as
colunas "Para quem" e "Conteúdo" do rodapé e o JSON-LD por página (`buildPageJsonLd`:
WebPage ou Article, BreadcrumbList, FAQPage). O prerender falha se uma página indexável sair sem JSON-LD. Cabeçalho, rodapé e a
moldura `PublicPage` das páginas públicas vivem em `src/landing/chrome.tsx`; o rodapé
leva "© {ano atual} Origami Lab" (`copyrightLine`), reaproveitado pelo `AppFooter`
em todas as telas do app (`src/components/layout/AppLayout.tsx`). Scripts de operação:
`npm run prerender`, `npm run og:image` (imagem social via Playwright) e
`npm run gsc:*` (Search Console pela API, `scripts/search-console.mjs`, credencial
fora do repositório). Decisões e tarefas: PUL-223, PUL-230 a PUL-241.

## Fluxo de um request (leitura de dados)

Fluxo canônico — exemplo real da aba Clientes de Empresas (US-0049), que lê por uma função RPC:

```mermaid
sequenceDiagram
    autonumber
    participant P as Componente<br/>ListaDeClientes.tsx:156-157
    participant H as Hook TanStack Query<br/>useClients.ts:34-42
    participant S as Service<br/>clientService.ts:37-41
    participant C as Cliente Supabase<br/>client.ts:11-17
    participant DB as Supabase Postgres<br/>(RLS por tenant/role)

    P->>H: useCarteiraDeClientes()
    H->>H: queryKey ['carteira-de-clientes', tenantId]<br/>(tenantId do AuthContext)
    H->>S: clientService.carteira(tenantId)
    S->>C: rpc('carteira_de_clientes', { p_tenant })
    C->>DB: POST /rest/v1/rpc/carteira_de_clientes (JWT do usuário)
    DB-->>C: linhas da carteira, com Parceiros e clientes de antes do Pulse (US-0051)<br/>(a função confere a capacidade no tenant)
    C-->>S: data
    S-->>H: ClienteDaCarteira[]
    H-->>P: { data, isLoading, error }
```

Mutations seguem o mesmo caminho e invalidam a queryKey no `onSuccess`
(ex.: `src/hooks/useProjectGpo.ts:50-62`, que também emite toast).

**Escala real** (contada do código em 25/11/2026, US-0046): 85 páginas, 166 hooks, 70 services, 40 Edge Functions.

## Autenticação

- `AuthProvider` (`src/contexts/AuthContext.tsx:53-64`) expõe `user`,
  `session`, `employee`, papéis derivados de `user_roles` (`admin` implica
  `manager` e `rh` — `AuthContext.tsx:90-138`).
- Bootstrap: `onAuthStateChange` registrado **antes** de `getSession()`
  (`AuthContext.tsx:162-206`); sessão sem funcionário ativo é derrubada com
  `accessDenied` (`AuthContext.tsx:152-160`).
- Troca de senha usa a RPC `complete_password_change` (SECURITY DEFINER),
  pois UPDATE direto é bloqueado pelo trigger
  `prevent_employee_self_escalation` (`AuthContext.tsx:310-346`).
- Offline (PWA): snapshot do employee em localStorage com TTL 24h
  (`AuthContext.tsx:20-35`).

### Microsoft SSO (ADR-0016)

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuário
    participant F as SPA<br/>AuthContext.tsx:262-282
    participant M as MSAL popup<br/>msalClient.ts:183-199
    participant B as microsoft-auth.html<br/>microsoftAuthBridge.ts:14
    participant E as Edge Function<br/>microsoft-sso/index.ts
    participant SB as Supabase Auth

    U->>F: signInWithMicrosoft()
    F->>M: acquireMicrosoftIdToken()<br/>(silent → popup)
    M->>B: redirect /microsoft-auth.html
    B-->>F: broadcastResponseToMainFrame() (idToken)
    F->>E: functions.invoke('microsoft-sso', { idToken })
    E->>E: verifica JWT via JWKS do tenant<br/>+ valida tid (index.ts:91-109)
    E->>SB: service role: busca employee,<br/>generateLink(magiclink) (index.ts:120-161)
    E-->>F: { tokenHash }
    F->>SB: auth.verifyOtp({ token_hash, type: 'email' })
    SB-->>F: sessão Supabase
```

O `msalClient` serve dois tipos de token, com finalidades que não se misturam:
**ID token** (`acquireMicrosoftIdToken:183`), prova de identidade que só a Edge
Function valida, e **access token do Graph**
(`acquireGraphTokenForScopes:218`), usado para chamar a API. O segundo aceita o
conjunto de escopos por parâmetro para permitir consentimento incremental — o
seletor de pasta do OneDrive pede `Files.ReadWrite.All`, o de salas pede
`Place.Read.All` (exige admin) e o de categorias `MailboxSettings.Read`, sem contaminar as
aquisições de agenda e e-mail. Para leitura que não pode abrir popup (cor da
categoria na grade da agenda) existe `acquireGraphTokenSilentlyForScopes:240`,
que só usa consentimento já dado. Ver `.harness/integrations/onedrive.md`.

## PWA / Service worker (`src/sw.ts`)

- Cacheia **apenas GETs** ao REST do Supabase de uma allowlist de 15 tabelas
  (`sw.ts:11-16, 56-59`), estratégia NetworkFirst com timeout 4s, expiração
  24h / 250 entradas (`sw.ts:60-64`).
- Isolamento por sessão: chave de cache carrega hash SHA-256 do `sub` do JWT;
  resposta sem fingerprint válido não é gravada (`sw.ts:29-54`).
- Logout envia `CLEAR_PRIVATE_CACHES` e apaga o cache privado
  (`sw.ts:67-69`, `AuthContext.tsx:300-308`).

### Push (`public/push-sw.js`)

- Só entrega notificação, sem cache. Escopo `/push/` para não disputar `/` com o `sw.ts`:
  ligar o push no desktop não liga o cache offline (ADR-0004/0043, ADR-0050).
- Inscrição em `src/lib/webPush.ts` (`subscribeToPush`), gravada em `push_subscriptions`
  pelo `useWebPush`; só conta como ativa se a linha do funcionário logado existir
  (computador compartilhado).
- Clique na notificação: com o Pulse aberto, o SW manda `PULSE_NAVIGATE` e o
  `PushNavigationListener` navega pelo router (o SW não controla a página); sem janela,
  abre uma nova.

## Divergências código × doc

1. **Camada de service não é obrigatória na prática.** O fluxo canônico é
   página → hook → service → supabase, mas hoje **73 dos 122 hooks importam o
   cliente Supabase diretamente** (47 passam por `src/services/`), e 12 páginas
   + 21 componentes acessam `@/integrations/supabase/client` sem hook/service.
   Não há ADR ou pattern que exija a camada — se o time quiser torná-la regra,
   cabe ADR + pattern; senão, esta doc registra o estado real.
2. **`/projects/:id` usa apenas `ProtectedRoute`** (`App.tsx:294-301`),
   enquanto `/projetos` (Portfolio) exige `requireManager`. Coerente com
   ADR-0002 (acesso de recurso/PM ao próprio projeto), mas vale confirmar que
   a autorização fina acontece via RLS, não via rota.

8. Módulo(s) da tabela de rotas sem `path` correspondente no `App.tsx` atual: GPO (regeneração de 2026-09-09). Confirmar se a rota foi removida ou renomeada e ajustar a tabela.
