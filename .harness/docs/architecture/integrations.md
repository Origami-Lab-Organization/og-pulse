---
sources:
  - supabase/functions/**
  - supabase/config.toml
  - src/services/microsoftGraphService.ts
  - src/lib/analytics.ts
  - src/lib/session.ts
  - src/integrations/microsoft/msalClient.ts
  - src/integrations/microsoft/config.ts
  - src/lib/faceRecognition.ts
  - supabase/migrations/20260622130000_installment_nf_alert_cron.sql
  - supabase/migrations/20260717120000_time_tracking_reminders_cron.sql
  - supabase/migrations/20260622130000_installment_nf_alert_cron.sql
  - supabase/migrations/20260929120000_prospeccao_absorve_oportunidades.sql
  - src/services/cnpjLookupService.ts
  - supabase/functions/_shared/receita.ts
  - supabase/migrations/20261013130000_receita_preserva_regime.sql
  - supabase/functions/company-site-scan/index.ts
  - supabase/functions/company-funding-check/index.ts
  - supabase/functions/company-watch/index.ts
  - scripts/import-fomento.mjs
  - supabase/functions/lei-do-bem-sync/index.ts
  - supabase/functions/_shared/leiDoBem.ts
  - supabase/migrations/20261013120000_lei_do_bem_automatica.sql
  - supabase/migrations/20260831120000_realtime_publication_and_cron_via_vault.sql
  - apps/mcp-drive/src/index.ts
  - apps/mcp-activities/src/index.ts
  - apps/mcp-prospeccao/src/index.ts
  - supabase/functions/_shared/contaAzul.ts
  - supabase/functions/_shared/contaAzulConexao.ts
  - supabase/functions/_shared/cifra.ts
  - src/services/contaAzulService.ts
  - supabase/migrations/20261001120000_conta_azul_conexao.sql
  - supabase/migrations/20261001130000_conta_azul_sincronizacao.sql
  - supabase/functions/_shared/contaAzulSync.ts
  - supabase/functions/notify-personal-kanban-reminders/index.ts
  - supabase/migrations/20261021135000_meu_kanban_lembretes_e_configuracao.sql
  - public/push-sw.js
  - src/lib/webPush.ts
  - apps/transcription-worker/worker.py
  - apps/insights-runner/src/claude.ts
  - apps/insights-runner/src/fila.ts
  - supabase/functions/teams-transcripts-sync/index.ts
  - supabase/functions/teams-meeting-register/index.ts
  - supabase/functions/empresas-receita/index.ts
  - supabase/functions/retrato-da-base/index.ts
  - scripts/receita/sincronizar-base.ts
  - scripts/receita/calibrar-por-setor.ts
  - scripts/receita/vps/preparar-vps.sql
  - scripts/receita/vps/esquema.sql
---

# Mapa de Integrações

> Derivado do código em 2026-08-31; transcrição de reunião acrescentada em 2026-09-24 e ligada à tela em 2026-10-21; Conta Azul incluído em 2026-10-01; base da Receita na VPS em 2026-11-16, filtros, busca e faturamento estimado em 2026-11-17, distância de Formiga em 2026-11-18 e relação com a Origami em 2026-11-18 (`empresas-receita` lê também clientes, empresas da Prospecção, oportunidades e projetos do tenant com a sessão da pessoa, US-0019) e funcionários confirmados pelo time em 2026-11-18 (lidos da empresa da Prospecção, US-0020; ADR-0053); fit por serviço e retrato da Base em 2026-11-24 (US-0014, ADR-0055: a carga grava a nota de cada serviço; a Edge Function `retrato-da-base`, só com a chave de serviço e chamada pelo `pg_cron` toda segunda e depois de cada carga, lê da VPS os números das empresas do Pulse com o mesmo `pulse_api` e grava o retrato pela função `atualizar_retrato_da_base`); decisões da Base (Descartada e "Não agora") em 2026-11-23 (`empresas-receita` lê `prospect_decisoes_da_base` do tenant com a sessão da pessoa e passa à VPS as raízes a esconder; US-0010); regime tributário em 2026-11-19 (lido da empresa da Prospecção junto com os funcionários, para limitar a estimativa no Lucro Presumido; base `capital` e calibração por setor pelo `scripts/receita/calibrar-por-setor.ts`, que lê os casos do time pelo CLI do Supabase, US-0018); `mcp-prospeccao` conferido de novo em 2026-11-23 depois da regra do BANT comprovado (US-0038: só texto das instruções e do `get_bant`; a regra mora em `src/lib/prospecting/bant.ts` e num gatilho do banco, sem integração, credencial ou fluxo novos); `mcp-prospeccao` conferido de novo em 2026-11-23 depois das Métricas do fluxo novo (US-0021: `get_prospecting_metrics` lê também `prospect_decisoes_da_base` e `prospect_bant_evidencias` com a sessão da pessoa, sem integração, credencial ou fluxo novos); `mcp-prospeccao` conferido de novo em 2026-11-23 depois de tirar os campos Anel e Tier (US-0017), sem mudança de integração, credencial ou fluxo; `mcp-prospeccao` conferido de novo em 2026-11-19 depois de `get_bant` e `propose_bant_evidence` (US-0024, ADR-0054): leem e gravam `prospect_bant_evidencias` com a sessão da pessoa, sem integração, credencial ou fluxo novos — a busca na web é a do Claude de quem usa; conferido de novo em 2026-11-18 depois do campo `tipo_conta` no `mcp-prospeccao` (US-0008), sem mudança de integração, credencial ou fluxo; `empresas-receita` conferida de novo em 2026-11-24 depois da distância escolhida pela pessoa e das atividades tiradas da lista (US-0040, US-0041: filtros novos, sempre por parâmetro, sem integração, credencial ou fluxo novos); `empresas-receita` conferida de novo em 2026-11-25 (US-0053): quando a Base não tem a empresa, o modo ficha devolve o que o Pulse guarda dela (`prospect_companies.receita`, retrato `base_*` e a relação), lido com a sessão da pessoa — sem integração, credencial ou fluxo novos, e o Supabase continua sem guardar nada da Base; `empresas-receita` conferida de novo em 2026-11-26 (US-0054): lê também `prospect_companies.funcionarios_faixa` junto com os funcionários do time, com a sessão da pessoa, sem integração, credencial ou fluxo novos; conferida de novo em 2026-11-27 (US-0056): lê também a faixa, a origem, a confiança e a fonte do faturamento e dos funcionários informados (`faturamento_min/max/confianca/fonte`, `funcionarios_min/max/base/confianca/fonte`), com a sessão da pessoa, sem integração, credencial ou fluxo novos; conferida de novo em 2026-11-27 (US-0051): lê também `prospect_marcas_da_empresa` (Parceiro e "Cliente antes do Pulse") com a sessão da pessoa, devolve `parceiro` na lista e na ficha e aceita `parceiro` no filtro de relação, sem integração, credencial ou fluxo novos; runner de insights de IA em 2026-11-27 (US-0057, ADR-0057: processo no Mac de quem gera, com a assinatura do Claude Code dessa pessoa e o login dela no Pulse; só conexão de saída); `empresas-receita` conferida de novo em 2026-11-27 (US-0052): o cadastro de clientes só liga os projetos à raiz do CNPJ e deixa de bastar para "Já foi cliente", sem integração, credencial ou fluxo novos.
> Quem chama quem, com que credencial.

## Visão geral

```mermaid
flowchart LR
    subgraph Browser["Browser (SPA)"]
        SPA[React App]
        FACE["face-api (local, pesos via jsDelivr)<br/>faceRecognition.ts:1-12"]
    end

    subgraph Supabase
        REST[(Postgres + RLS)]
        EF[Edge Functions x39]
        CRON[pg_cron + pg_net]
        SMTP[Auth SMTP<br/>convites/recovery]
    end

    subgraph Microsoft
        ENTRA[Entra ID<br/>OAuth PKCE]
        GRAPH[Graph v1.0<br/>Calendário + Email + OneDrive]
    end

    subgraph VM["VM propria (ADR-0039)"]
        WRK["worker de transcricao<br/>WhisperX, Python"]
    end

    subgraph VPSR["VPS da base da Receita (ADR-0053)"]
        RECEITA[("Postgres 16 cnpj<br/>schema pulse: recorte da tela Empresas")]
    end
    DEV["scripts/receita/sincronizar-base.ts<br/>(máquina do time, carga manual)"]
    RUNNER["apps/insights-runner<br/>(Mac de quem gera, ADR-0057)"]

    EXT1[Resend<br/>email transacional]
    EXT2[Anthropic<br/>análise de mercado]
    EXT3[Anthropic<br/>parse Cartão CNPJ]
    EXT4[BrasilAPI<br/>consulta pública de CNPJ]
    EXT9[CNPJá aberta<br/>reserva da consulta de CNPJ]
    EXT5[BNDES CKAN · FINEP · CGU Transparência<br/>fomento público]
    EXT6[Site oficial da empresa<br/>leitura com proteção SSRF]
    EXT7[Conta Azul API v2<br/>OAuth2 por empresa · só leitura]
    EXT8[MCTI · Lei do Bem<br/>índice de lotes + PDFs]
    EXT10[Serviço de push do navegador<br/>FCM · Mozilla · Apple]
    EXT11[Claude Code<br/>assinatura de quem gera · busca na web]

    SPA -->|"JWT anon (RLS)"| REST
    SPA -->|functions.invoke| EF
    SPA -->|"MSAL popup, sem secret<br/>msalClient.ts:51-54"| ENTRA
    SPA -->|"Bearer MSAL<br/>microsoftGraphService.ts:101"| GRAPH
    SPA -->|"consentimento incremental Files/Place/MailboxSettings<br/>msalClient.ts:218"| GRAPH
    CRON -->|"Bearer service_role<br/>installment_nf_alert_cron.sql e demais crons"| EF
    EF -->|service role| REST
    EF -->|"JWKS (verificação idToken)<br/>microsoft-sso/index.ts:91-95"| ENTRA
    EF -->|API key| EXT1
    EF -->|API key| EXT2
    EF -->|API key| EXT3
    EF --> SMTP
    EF -->|"company-funding-check (POST CKAN, chave CGU)"| EXT5
    EF -->|"company-site-scan (http/https, DNS público)"| EXT6
    SPA -->|"redireciona para autorizar<br/>login.contaazul.com (state de uso único)"| EXT7
    EF -->|"conta-azul-* · Basic client_secret no token,<br/>Bearer do tenant (cifrado AES-GCM no banco)"| EXT7
    CRON -->|"company-watch diário (Receita)"| EF
    CRON -->|"lei-do-bem-sync de hora em hora"| EF
    CRON -->|"notify-personal-kanban-reminders a cada minuto,<br/>só quando has_due_personal_kanban_reminders()"| EF
    SPA -->|"PushManager.subscribe (VAPID pública)<br/>SW próprio /push-sw.js, escopo /push/"| EXT10
    EF -->|"web-push · assinatura VAPID privada"| EXT10
    EF -->|"lei-do-bem-sync (índice a cada 6 h, PDFs ano-base 2024+, sem chave)<br/>também chamado pelo company-funding-check"| EXT8
    SPA -->|"GET /api/cnpj/v1, sem chave<br/>cnpjLookupService.ts"| EXT4
    RUNNER -->|"login de quem gera + chave publicável (RLS)<br/>fila, sinal de vida, insights e propostas"| REST
    RUNNER -->|"claude -p · só WebSearch e WebFetch<br/>sem MCP nem configurações do usuário"| EXT11
    SPA -->|"GET /office/{cnpj} quando a BrasilAPI falha<br/>sem chave, poucas por minuto"| EXT9
    MCP["apps/mcp-drive · mcp-activities · mcp-prospeccao<br/>(sessão da pessoa, sob RLS)"] --> REST
    MCP -->|"lookup_cnpj"| EXT4
    WRK -->|"puxa da fila, service role<br/>worker.py:pegar_job"| REST
    WRK -->|"URL pre-autenticada, SEM credencial<br/>worker.py:baixar"| GRAPH
    EF -->|"empresas-receita · TLS com certificado conferido, pulse_api só leitura<br/>depois de conferir sessão e prospeccao:ler"| RECEITA
    DEV -->|"túnel SSH · lê com pulse_leitura,<br/>grava pulse.empresas com pulse_carga"| RECEITA
```

## Serviços externos

| Serviço | Consumidor | O quê | Credencial |
|---|---|---|---|
| BNDES (dados abertos) · FINEP · Portal da Transparência (CGU) | Edge Function `company-funding-check` e `scripts/import-fomento.mjs` | Fomento público por CNPJ: operações BNDES na hora, FINEP por importação semanal, contratos federais. Contrato: `.harness/integrations/fomento-publico.md` | BNDES e FINEP sem chave; CGU com secret `TRANSPARENCIA_API_KEY` (configurada em 13/10/2026) |
| MCTI · Lei do Bem (índice de lotes e PDFs do parecer técnico) | Edge Function `lei-do-bem-sync` (`_shared/leiDoBem.ts`), pelo cron `lei-do-bem-sync-hourly` e a cada "Atualizar" do fomento | Empresas analisadas por ano-base, do 2024 em diante: lê o índice no máximo a cada 6 h, carrega até 4 PDFs por chamada em `fomento_publico` e recalcula a Lei do Bem das empresas já consultadas. Anos anteriores: `scripts/import-fomento.mjs`. Contrato: `.harness/integrations/fomento-publico.md` | Nenhuma (página pública) |
| Conta Azul (API v2) | Edge Functions `conta-azul-connect`, `conta-azul-callback`, `conta-azul-disconnect` (`_shared/contaAzul.ts`) | Conexão por empresa (OAuth2 Authorization Code), empresa conectada, revogação. Escopo do Conta Azul é de administrador; o adaptador só lê. Contrato: `.harness/integrations/conta-azul.md`, ADR-0044 | `CONTA_AZUL_CLIENT_ID`/`_SECRET` do app do Pulse; token de cada empresa cifrado com `CONTA_AZUL_TOKEN_KEY` |
| Site oficial da empresa | Edge Function `company-site-scan` | Redes, WhatsApp, telefones, e-mails genéricos e pistas de sistema publicados pela empresa. Contrato: `.harness/integrations/site-da-empresa.md` | Nenhuma |
| BrasilAPI (CNPJ) | Browser (`src/services/cnpjLookupService.ts`) e `mcp-prospeccao` (`lookup_cnpj`) | Dados públicos da empresa pelo CNPJ para o cadastro da Prospecção: razão social, nome fantasia, CNAE, cidade. Só o CNPJ sai. Contrato: `.harness/integrations/brasilapi-cnpj.md` | Nenhuma (API pública) |
| CNPJá aberta (CNPJ, reserva) | Os mesmos consumidores da BrasilAPI, só quando ela falha (`cnpjLookupService.ts`, tradução em `_shared/receita.ts`) | O mesmo cadastro, sem regime tributário; a RPC da Receita mantém o regime gravado. Contrato: `.harness/integrations/brasilapi-cnpj.md` (seção Reserva) | Nenhuma (API pública, poucas consultas por minuto) |
| Microsoft Entra ID | Browser (`msalClient.ts:54`) | Login OAuth Auth Code + PKCE | client_id público, sem secret (`config.ts:1-16`) |
| Google Identity (**planejado**, ADR-0029 / PUL-225) | Browser (Google Identity Services) → Edge Function `google-sso` | Login social: ID token OpenID Connect com escopos mínimos `openid email profile`. A função valida JWKS do Google, `iss`, `aud`, `exp` e `email_verified`, casa o e-mail com funcionário ativo (o tenant vem dele) e emite magiclink pela Admin API. Nada do Drive | `VITE_GOOGLE_CLIENT_ID` (público) no front; `GOOGLE_CLIENT_ID` como secret da função; sem client secret (só ID token) |
| Microsoft Graph v1.0 | Browser (`microsoftGraphService.ts:51`) | Calendário (`/me/calendarView`, `/me/events`) e Email (pastas de primeiro nível via `/me/mailFolders` — `listMailFolders`, `:692` —, mensagens por pasta `/me/mailFolders/{id ou alias}/messages`, `/me/messages/{id}` com `internetMessageId` — `:1122`); escopos `Calendars.ReadWrite`, `Mail.Read` (`:59`). Gravação automática da reunião do Teams (`/me/onlineMeetings`, `PATCH recordAutomatically`) com `OnlineMeetings.ReadWrite` pedido só no uso (`ONLINE_MEETING_SCOPES`, ADR-0039). Desde 21/10/2026 a aba E-mails está no menu de todos, e o e-mail aberto pode ser salvo no projeto como cópia em `project_emails` (ADR-0047) | Bearer MSAL, renovado silent; backend nunca vê o token |
| Microsoft Graph — OneDrive | Browser (`microsoftGraphService.ts:1199-1479`) | Seletor de pasta raiz do projeto: `/me/drive/root`, `/drives/{id}/items/{id}/children`, `/me/drive/sharedWithMe` e `/shares/u!{b64}/driveItem`; upload (`uploadDriveFile`, `:1427`, devolve o item criado) e `ensureDriveFolder` (`:1459`), usados também para copiar anexos de e-mail salvo no projeto para `E-mails/<data> <assunto>` (ADR-0047), e para os arquivos do Estudo da conta (US-0053): uma pasta por empresa, `<nome> (<CNPJ>)`, dentro da pasta do Comercial que o admin escolhe em Configurações › Integrações (`onedrive_do_comercial`); tirar o arquivo do estudo o apaga do OneDrive (`deleteDriveItem`). Escopo `Files.ReadWrite.All` **em conjunto separado** (`FILES_SCOPES`, `:1199`) | Bearer MSAL adquirido por consentimento incremental (`msalClient.ts:218`), só ao abrir o seletor |
| Microsoft Graph — Salas de reunião | Browser (`microsoftGraphService.ts:543-627`) | Campo Local do compromisso: lista salas por `/places/microsoft.graph.room` (`listMeetingRooms`, `:554`) e livre/ocupada por `POST /me/calendar/getSchedule` em lotes de 20 (`getRoomsAvailability`, `:591`). A sala escolhida vai como convidado `resource` e como `location` de sala (`eventAttendees`, `:323`). Escopo `Place.Read.All` **em conjunto separado** (`ROOMS_SCOPES`); `getSchedule` usa o `Calendars.ReadWrite` já concedido | Bearer MSAL por consentimento incremental (`msalClient.ts:218`), só ao abrir o seletor de salas; exige consentimento de admin |
| Microsoft Graph — Categorias do Outlook | Browser (`microsoftGraphService.ts:628-645`) | Lista mestre `/me/outlook/masterCategories` (`listOutlookCategories`) para o campo Categoria do compromisso e a cor do evento na grade. Marcar categoria e lembrete (`categories`, `isReminderOn`, `reminderMinutesBeforeStart`) no evento usa o `Calendars.ReadWrite` já concedido. Escopo `MailboxSettings.Read` **em conjunto separado** (`CATEGORIES_SCOPES`), consentível pela própria pessoa | Popup só ao abrir o seletor; a grade usa `acquireGraphTokenSilentlyForScopes` (`msalClient.ts:240`) e fica sem cor se não houver consentimento |
| Resend | `send-invite-email/index.ts:135`, `send-candidate-hired-email/index.ts:126`, `notify-personal-kanban-reminders` | Email transacional (ver divergência 2); lembrete do Meu Kanban para quem não desligou o e-mail | `RESEND_API_KEY` |
| Serviço de push do navegador (Web Push) | `notify-personal-kanban-reminders` (envio), `src/lib/webPush.ts` (inscrição) | Lembrete do Meu Kanban com o Pulse fechado. Inscrição por funcionário e navegador em `push_subscriptions`; 404/410 apaga a inscrição. ADR-0050 | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (Edge); `VITE_VAPID_PUBLIC_KEY` (front) |
| Anthropic | `market-analysis-start/index.ts:317` (Opus 4), `market-analysis-refine/index.ts:37` (Sonnet 4) | Relatórios de análise de mercado | `ANTHROPIC_API_KEY` |
| Anthropic (Opus 5) | `parse-cnpj-card/index.ts:70-89` | Extração de Cartão CNPJ (PDF em base64 via bloco `document`), com schema Zod em `output_config` — o modelo é obrigado ao formato, sem pós-processamento de markdown; usado por `ClientForm` e `SupplierFormDialog` | `ANTHROPIC_API_KEY` |
| Amplitude, modo **vitrine** | Browser, `src/lib/analytics.ts` → `startVisitorAnalytics` em `src/main.tsx`, só sem sessão guardada (`src/lib/session.ts`) | Instância `vitrine`: `identityStorage: 'none'` (sem cookie), `trackingOptions.ipAddress: false`, sem replay; autocapture só de páginas vistas e atribuição (referrer/UTM). Mede a vitrine e o cadastro; referrers de IA (chatgpt.com, perplexity.ai, gemini.google.com) medem GEO (PUL-239, ADR-0030) | chave pública de browser no código |
| Amplitude, modo **produto** (autocapture + session replay 100%) | `startProductAnalytics`, chamado por `AuthContext.applyEmployeeResult` **só com funcionário ativo**; cala a vitrine e herda seu device id; `setOptOut(true)` no `signOut` | Gravação de sessão e eventos nomeados da área logada (`AlocacaoPage`/`EmployeeAllocationPanel`). Nunca roda antes do login | idem |
| Reconhecimento facial | `src/lib/faceRecognition.ts:1-12` | **100% local no browser** (`@vladmandic/face-api`), threshold 0.6; só os pesos vêm da CDN jsDelivr | — |
| Microsoft Graph — transcrição do Teams (ADR-0052) | Edge Function `teams-transcripts-sync` (cron de 10 em 10 min) | `getAllTranscripts` por organizador e o `/content` em WebVTT de cada transcrição de reunião vinculada ao projeto. Contrato: `.harness/integrations/teams-transcricao.md` | App próprio "Pulse — Transcrições", client credentials: `MICROSOFT_TRANSCRIPTS_CLIENT_ID`/`_SECRET`, permissão de aplicação `OnlineMeetingTranscript.Read.All` limitada por application access policy do Teams |
| Base da Receita (VPS própria, ADR-0053) | Edge Functions `empresas-receita` (leitura) e `retrato-da-base` (retrato na empresa do Pulse, ADR-0055) e `scripts/receita/sincronizar-base.ts` (carga, pelo túnel SSH) | Matrizes ativas fora ME e EPP, sem órgãos públicos, condomínios, igrejas, partidos e candidatos, com RAIS, dívida ativa da PGFN, setor e ramo da CNAE e faturamento estimado (RAIS × receita por pessoa da classe e do porte do IBGE, combinada com o capital social a partir de R$ 10 mi e ajustada pelo fator do setor calibrado com casos do time; sem RAIS, o capital social a partir de R$ 10 mi fora de holdings, imobiliárias e SPEs, o modelo de empresas parecidas ou o piso do porte) e distância de Formiga em linha reta (sedes municipais do IBGE) já calculados, recortadas em `pulse.empresas` para a tela Empresas (tabela e índices em `scripts/receita/vps/esquema.sql`, aplicado pela carga). **O Supabase não guarda nada dela** (plano gratuito). Contrato: `.harness/integrations/base-receita-vps.md` | `RECEITA_DB_URL` (usuário `pulse_api`, só leitura, 5 s por consulta) e `RECEITA_DB_CA` (autoridade própria que emitiu o certificado da VPS; TLS conferido, driver `deno-postgres`) na função; `pulse_leitura` e `pulse_carga` só pelo túnel, em arquivos locais fora do repo |
| Runner de insights (Mac de quem gera, ADR-0057, US-0057) | `apps/insights-runner/src/fila.ts`, `apps/insights-runner/src/claude.ts` | Puxa os pedidos de `prospect_insights_pedidos` **do próprio dono**, roda o Claude Code com a assinatura dele (só `WebSearch` e `WebFetch`, sem MCP, sem as configurações e os ganchos do usuário, pasta temporária, `--json-schema`) e grava `prospect_company_insights` e `prospect_porte_propostas`. Dá sinal de vida a cada 30 s em `prospect_insights_runners`. **Não expõe porta** (só conexão de saída) e **não usa a chave de serviço** | `PULSE_EMAIL`, `PULSE_PASSWORD`, chave publicável em `~/.og-pulse/insights-runner.env`; o login do Claude Code fica no keychain da pessoa |
| Worker de transcrição (VM própria, ADR-0039, plano B) | `apps/transcription-worker/worker.py` | Puxa job pendente de `meeting_transcriptions`, baixa a gravação do OneDrive pela URL pré-autenticada e devolve o texto. **Não expõe porta** (só conexão de saída) e **não recebe credencial do Graph** | `SUPABASE_SERVICE_ROLE_KEY` na VM; `HF_TOKEN` para a separação de vozes (pyannote) |
| SMTP do Supabase Auth | `create-employee-user`, `resend-employee-invite`, `request-first-access`, `register-tenant` | Convites, recovery links e confirmação de e-mail do autocadastro (`resend` tipo `signup`, redireciona para `/boas-vindas`) | interno Supabase |

## Edge Functions por grupo

**SSO** — `microsoft-sso`: valida idToken via JWKS + `tid` e emite magiclink
`tokenHash` (`index.ts:91-111, 152-161`). `verify_jwt=false`
(`config.toml:5-7`). Ver ADR-0016 e sequência no `overview.md`.
`google-sso` (**planejada**, ADR-0029 / PUL-225): mesmo desenho, com JWKS do Google, `iss`
`accounts.google.com`, `aud` igual ao client id e `email_verified`; sem `tid`, o tenant vem do
funcionário. O que for comum às duas funções sai para `_shared/` quando a segunda nascer.

**RH / convites** — `create-employee-user` (convite via `inviteUserByEmail`,
valida JWT manualmente — `index.ts:108, 263-267`; resolve o perfil da pessoa pelo nome: `admin` →
"Admin", `manager` → "Gerente", `rh` → "DP" (o perfil "RH" virou "DP" na migration
20261201100000), senão "Colaborador"), `resend-employee-invite`
(exige admin — `index.ts:91`), `request-first-access` (público),
`register-tenant` (autocadastro público, PUL-227: corpo validado com zod, honeypot
`website`, limite por IP e por e-mail em `signup_attempts`, usuário nasce não confirmado e a
confirmação sai pelo SMTP do Auth via `auth.resend` tipo `signup`; rollback de tenant,
usuário e funcionário em falha), `recalculate-employee-costs`, `send-candidate-hired-email`,
`send-invite-email`.

**Ponto / facial** — `record-time-punch` (recebe `face_match_status` calculado
**no cliente** — `index.ts:330-349`), `enroll-face-profile` (descriptor de 128
floats), `delete-face-profile`, `submit-time-adjustment`,
`decide-time-adjustment`, `register-absence-period`.

**Notificações in-app** (gravam em `notifications`, sem serviço externo):

| Função | Agendamento (pg_cron → pg_net) |
|---|---|
| `notify-time-tracking-reminders` | `0 9 * * *` — `20260717120000_*.sql:21-34` |
| `notify-installment-alerts` | `0 8 * * *` — `20260622130000_*.sql:22-35` |
| `notify-personal-kanban-reminders` | `* * * * *`, com a chamada condicionada a `has_due_personal_kanban_reminders()` — `20261021135000_*.sql`. Além do Inbox, manda e-mail (Resend) e push (VAPID). Reserva com `claim_due_personal_kanban_reminders` (SKIP LOCKED): no máximo uma entrega, janela de 6 h (ADR-0050) |
| `notify-timesheet-reminder`, `notify-timesheet-pending`, `timesheet-alert-managers`, `timesheet-reminder-employees` | **sem cron no repo e sem chamador** (ver divergência 3) |

Crons só-SQL (sem edge function): ativação de versões de employee `0 3 * * *`
(`20260721150000_*.sql:85-88`); recálculo trimestral de ticket médio
(`20260806130000_*.sql:193-197`, `20260806140000_*.sql:194-198`); arquivamento do Feito do
Meu Kanban `30 6 * * *` (`archive_done_personal_kanban_cards()`, `20261021135000_*.sql`).

**Integração Conta Azul** (ADR-0044) — `conta-azul-connect` grava `state` de uso único e
devolve a URL de autorização; `conta-azul-callback` consome o `state`, troca o código, lê a
empresa conectada e guarda o token cifrado; `conta-azul-disconnect` revoga no Conta Azul e
apaga a conexão. As três validam a sessão dentro (`verify_jwt=false`), exigem
`integracoes:gerir` e escrevem com service role, porque token e state não têm policy. A
renovação passa pela trava `conta_azul_claim_refresh`: o refresh token rotaciona.
`conta-azul-sync` (parte 2) mantém o espelho de parcelas e centros de custo: cron a cada 15 min
(Bearer service role) ou "Sincronizar agora" (sessão + `integracoes:gerir`), em segundo plano
via `EdgeRuntime.waitUntil`, com trava `conta_azul_claim_sync`.
Função chamada pelo cron reconhece o cron por `_shared/chamadaDeServico.ts`
(`public.caller_is_service_role()`): a chave do Vault (JWT legado) e a `SUPABASE_SERVICE_ROLE_KEY`
do ambiente têm formatos diferentes, e comparar as strings deixou `company-watch` e
`conta-azul-sync` respondendo 401 a todo cron até 01/10/2026.

**Análise de mercado** — `market-analysis-start` / `-refine` / `-status`
(jobs em `market_analysis_jobs`).

**Transcrição de reunião** — `transcription-enqueue`: enfileira a transcrição de uma
gravação do OneDrive (ADR-0039). O insert em `meeting_transcriptions` vai com o **token da
pessoa** (userClient, sem devolver a linha), então quem autoriza é a policy
(`can_request_meeting_transcription`), não a função; o service role entra só para gravar a
URL pré-autenticada em `meeting_transcription_sources`, tabela sem policy nem GRANT para o
cliente, e para desfazer a linha se esse insert falhar. Gravação já enviada que está em
`falhou` volta para a fila pela mesma função, depois de conferir a mesma regra com o
usuário do token. A URL passa por allowlist de host (`HOSTS_PERMITIDOS`): sem ela, um corpo
escolhido pelo cliente faria a VM baixar qualquer endereço — SSRF com a nossa rede do outro
lado. Ela nunca é registrada em log nem devolvida ao cliente. O aviso de pronta ou não
concluída vai para `notifications` pelo trigger `meeting_transcriptions_notify_finished`.

**Transcrição do Teams** (ADR-0052) — `teams-meeting-register` vincula reunião do Teams ao projeto: valida o
id token do Entra como o `microsoft-sso`, exige e-mail do token igual ao do funcionário logado e
`can_request_meeting_transcription`, e grava o `oid` como organizador em `project_online_meetings` (só a
service role escreve ali), com o horário da reunião que a Agenda conhece (`starts_at`/`ends_at`/`is_series`, para a
aba mostrar se ela aconteceu e se a transcrição veio). `teams-transcripts-sync` (cron de 10 em 10 min com a chave de serviço, ou o botão "Buscar transcrições agora" com a
sessão de quem pode pedir transcrição no projeto, restrito a ele) traz a
transcrição pronta do Teams das reuniões vinculadas, com a credencial do app próprio; o token do app só vai
para URL de `graph.microsoft.com`. Sem os secrets do app, responde `nao_configurado` e não faz nada.

**Empresas da Receita** (ADR-0053) — `empresas-receita`: a tela Comercial > Empresas lê a
base da Receita, que mora numa VPS. Valida a sessão dentro (`verify_jwt=false`), confere
`has_capability(..., 'prospeccao:ler')` no tenant da pessoa (401/403) e só então consulta o
Postgres da VPS com `pulse_api`. Três modos: a página filtrada (até as 10 mil primeiras de
cada ordem), o total filtrado (conta até 100 mil) e a busca de CNAE por código ou descrição
(US-0003); página e total aceitam a busca por nome, CNPJ ou cidade (US-0005), com o
termo sempre como parâmetro. A ordem por faturamento estimado (US-0006) lê em duas partes,
primeiro as estimadas, por um índice parcial, e depois as que só têm o piso do porte, pelo
CNPJ, para um filtro quase todo de piso não percorrer o índice inteiro. Ordem e filtros vêm de listas fechadas e viram parâmetros, nunca texto de SQL;
valor fora da lista é 400. Erro do banco vira 503, com só o nome do erro no log: a mensagem
do driver pode trazer o endereço da VPS.

**Seed** — `seed-admin` (protegido por `SEED_SECRET_TOKEN` — `index.ts:17`),
`seed-demo-tenant` (ver ponto de atenção 1).

**MCP** — três servidores MCP de saída, todos operando **sob a RLS**: entram com as
credenciais da própria pessoa usando a chave publicável, então enxergam só o que ela
enxerga. `apps/mcp-drive` (arquivos, leitura de projeto e horas), `apps/mcp-activities`
(kanban de atividades) e `apps/mcp-prospeccao` (o comercial, desde 23/09/2026), cada
um com sessão em arquivo próprio sob `~/.og-pulse/`, 0600 — o supabase-js rotaciona o
refresh token, e um arquivo compartilhado faria os processos se derrubarem.

`mcp-prospeccao` não duplica regra: a cadência é do trigger no banco, descartar/reabrir
vêm de `src/lib/prospecting/transitions.ts` (o mesmo módulo da tela) e rótulos/métricas
são importados de `src/` pelo alias `@/`, resolvido pelo esbuild. A situação "Abordar /
Não abordar" da empresa vem de `src/lib/prospecting/companyStatus.ts` (a mesma regra da
tela Empresas), e tarefa herda tenant e responsável do contato pelo trigger
`prospect_tasks_inherit_parent`. A única regra própria do MCP é a de duplicidade no
cadastro conversacional (`apps/mcp-prospeccao/src/duplicidade.ts`: cliente já ligado →
CNPJ → LinkedIn → nome sem contradição), que só lê e escolhe a empresa — o banco segue recusando CNPJ e
LinkedIn repetidos.

Desde 28/09/2026 a Prospecção é o quadro comercial de ponta a ponta e o contato termina
nela mesma, em Ganho ou Perda — a conversão em Oportunidade saiu. Em 29/09/2026 as
ferramentas de Oportunidade (`list_opportunities`, `create_opportunity`,
`update_opportunity`, `move_opportunity_stage`) saíram do `mcp-drive` (versão 2.0.0), e o
MCP deixou de escrever em `leads`: `mcp-prospeccao` (1.1.0) é o único servidor comercial, e
as `instructions` dele dizem isso ao cliente. Na 1.2.0 (29/09/2026, ADR-0040) o contato
ganha valor estimado e observações (o concorrente veio junto e saiu em 30/09/2026,
migration `20260930120000`); `search_clients` liga a empresa a um
cliente da carteira (`client_id`, checado no tenant — a FK não olha tenant), `lookup_cnpj`
consulta a BrasilAPI pelo mesmo `cnpjLookupService.ts` da tela, e `get_contact` mostra o
orçamento e o projeto vinculados (`budgets/projects.prospect_id`), só leitura. Ganho e data de etapa usam as mesmas RPCs da
tela, `mark_prospect_won` e `set_prospect_stage` (`SECURITY INVOKER`); as regras de desfecho
são do trigger `prospects_outcome_rules`. `get_prospecting_metrics` monta o texto com
`src/lib/prospecting/periodMetrics.ts` e `metricsReadings.ts`, o mesmo cálculo da aba
Métricas.

`mcp-activities` usava `SUPABASE_SERVICE_KEY` até 02/09, o que bypassava a RLS e com
ela o `tenant_id`. Regra que fica: **MCP nunca usa service_role.** A RLS é a barreira
do produto, e um LLM no volante é exatamente o consumidor que não deve contorná-la —
capacidade nenhuma (ADR-0027) alcança quem não passa pela policy. Corolário: `tenant_id`
e autoria não são parâmetros de tool; derivam da sessão.

## Variáveis de ambiente

Não existe `.env.example` (vale criar). Frontend: `VITE_SUPABASE_PROJECT_ID`,
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`VITE_MICROSOFT_CLIENT_ID`, `VITE_MICROSOFT_TENANT_ID` — os dois últimos com
fallback hardcoded (`src/integrations/microsoft/config.ts:19-25`).

Edge Functions: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_TENANT_ID`,
`ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
`SEED_*`, `CONTA_AZUL_CLIENT_ID`, `CONTA_AZUL_CLIENT_SECRET`, `CONTA_AZUL_REDIRECT_URI`,
`CONTA_AZUL_TOKEN_KEY`, `RECEITA_DB_URL` (connection string do `pulse_api` na VPS) e
`RECEITA_DB_CA` (certificado da autoridade própria que emitiu o da VPS), ADR-0053.
A `LOVABLE_API_KEY` deixou de existir com a migração para Supabase
próprio — nenhuma function depende mais do gateway do Lovable.
pg_cron lê os segredos do Vault via `public.cron_secret()`
(`20260831120000_realtime_publication_and_cron_via_vault.sql`); o desenho
anterior usava os settings `app.supabase_url` e `app.service_role_key`, que
nunca foram aplicados e deixaram os três jobs falhando desde 22/06.

## Pontos de atenção (código, preexistentes — candidatos a TD/correção)

1. **`seed-demo-tenant` é endpoint aberto**: `verify_jwt=false`
   (`config.toml:43`), sem verificação de token/header no código, e com
   credenciais demo hardcoded (`index.ts:21-25`).
2. **`recalculate-employee-costs`** tem `verify_jwt=false` sem checagem de chamador no
   corpo. `register-tenant` é público **de propósito** (autocadastro, PUL-227) e desde 09/09
   valida o corpo com zod, tem honeypot e limite por IP/e-mail; falta captcha (Turnstile,
   pendente de chaves) e a constraint única de CNPJ no banco (a função já recusa repetido).
3. **`market-analysis-start` confia em `userId`/`tenantId` do body** sem
   validar sessão (`index.ts:274-282`) — quebra o modelo de autorização por
   recurso.
4. **Verificação facial é client-side**: `record-time-punch` aceita
   `face_match_status`/`score` calculados no navegador (`index.ts:330-349`) —
   o servidor não re-verifica.
5. **`FILES_SCOPES` não pode ser fundido em `GRAPH_SCOPES`**
   (`microsoftGraphService.ts:1199` vs `:59`; o mesmo vale para `ROOMS_SCOPES`, `:543`, e `CATEGORIES_SCOPES`, `:628`). `GRAPH_SCOPES` é usado em toda
   aquisição de token, inclusive as silenciosas de agenda; somar o escopo de
   arquivos ali faria agenda e e-mail exigirem o consentimento de admin de
   `Files.ReadWrite.All` e quebrarem num tenant sem ele. Ver
   `.harness/integrations/onedrive.md`.

## Divergências código × doc

1. **Nomenclatura**: resolvida em 29/09/2026 — a função e o cron `notify-lead-follow-ups`
   saíram junto com a tabela `leads` (Prospecção absorveu Oportunidades, migração
   20260929120000).
2. **Resend meio-desligado**: `resend-employee-invite` e
   `request-first-access` declaram "não usa mais Resend" (`index.ts:7` de
   cada), mas `send-invite-email` (sem nenhum chamador no repo — provável
   legada) e `send-candidate-hired-email` ainda dependem dele.
3. **4 funções de lembrete de timesheet órfãs** (sem cron no repo e sem
   chamador): ou o agendamento vive só no painel do Supabase (documentar), ou
   são código morto.
