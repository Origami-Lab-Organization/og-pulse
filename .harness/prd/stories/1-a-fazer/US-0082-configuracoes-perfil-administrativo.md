# US-0082 — Perfil Administrativo

- **Status:** A fazer
- **Tipo:** história
- **Prontidão:** precisa de refino
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, na revisão do #137, 02/12/2026
- **Relacionadas:** US-0072 (impostos do mês), US-0075 (quem tem cada perfil), ADR-0027 (capacidade
  derivada de papel)

## Descrição

**Como** dono de uma empresa que tem alguém cuidando do administrativo e do financeiro,
**quero** um perfil padrão "Administrativo",
**para** essa pessoa ver a folha, lançar os impostos e os recebimentos e cuidar dos dados financeiros
da conta sem ser admin.

### Contexto

Na revisão do #137 apareceu que lançar o DAS e mudar a alíquota dos orçamentos estava com
`financeiro:editar`, que o Gerente tem para os projetos dele. A correção criou `impostos:editar`, só
para o Admin. O Victor decidiu que essas tarefas são de um perfil novo, o Administrativo, e que o
Admin continua podendo.

## Decisões

- **O perfil vê a folha** e tem `impostos:editar` (Victor, 02/12/2026).
- **Lança recebimento nos projetos** e cuida dos demais dados financeiros da conta (Victor, 02/12/2026).
- **O Admin também tem** essas permissões.

## Perguntas para o refino

- Quais capacidades exatas entram no perfil (folha:ler? conciliacao:receber? financeiro:ler de todos
  os projetos? custo e margem?). Montar a lista a partir de `.harness/capability-matrix.md`.
- Vê salário individual ou só os totais da folha?
- O perfil nasce em todas as contas (padrão de conta nova e contas existentes) ou só no padrão?
- Lançar recebimento hoje exige qual capacidade, e o Gerente continua lançando nos projetos dele?
