# US-0084 — Painel do admin separado de "Minha conta"

- **Status:** A fazer
- **Tipo:** história
- **Prontidão:** precisa de refino
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 02/12/2026
- **Relacionadas:** US-0065 (Configurações em página própria), US-0068 (painel da conta), US-0075
  (Permissões), ADR-0058

## Descrição

**Como** pessoa que usa o Pulse,
**quero** que "Minha conta" e o painel de administração da empresa sejam lugares diferentes,
**para** não ver como "Configurações" o que é só meu, e o admin não misturar as regras da empresa com
as preferências dele.

### Contexto

Hoje tudo se chama "Configurações" (`/configuracoes`): a Visão geral e as telas da empresa, que só o
admin vê (`configuracao:editar` e capacidades vizinhas), e "Minha conta"
(`/configuracoes/minha-conta`), que todo membro tem. Para quem não é admin, a página de Configurações
mostra só "Minha conta".

## Decisões

- **Todo usuário tem "Minha conta"; só o admin tem o painel do admin** (Victor, 02/12/2026).
- O grupo "Pessoas e acesso" passa a se chamar "Permissões" em `CONFIG_NAV_ITEMS` (`src/components/layout/sidebar-nav.ts`), no PR #160 (Victor, 02/12/2026).

## Perguntas para o refino

- Nome e entrada de cada um: "Minha conta" no menu do avatar, e o painel do admin como? ("Administração",
  "Painel do admin", "Empresa"?) Onde fica a entrada do painel: avatar, menu lateral, ou os dois?
- Endereços: `/minha-conta` e `/admin`? (`/admin/*` hoje redireciona para `/configuracoes/*`; os links
  salvos e o retorno do Conta Azul precisam continuar funcionando.)
- O contador de pendências no avatar (hoje das Configurações) vai para a entrada do painel?
- O que fica em "Minha conta" além dos dados da pessoa e das preferências (notificações, senha, fuso)?
