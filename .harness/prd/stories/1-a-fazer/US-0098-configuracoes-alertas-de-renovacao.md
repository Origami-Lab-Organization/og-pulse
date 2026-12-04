# US-0098 — Alertas de renovação configurados pelo admin

- **Status:** A fazer
- **Tipo:** história
- **Prontidão:** NÃO REFINADA
- **Módulo:** Configuração do admin (alerta usado em Projetos)
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 04/12/2026
- **Aprovada por / em:** —
- **Relacionadas:** US-0043 (encerramento com renovação), US-0068 (painel do admin)

## Descrição

**Como** admin,
**quero** configurar os alertas de renovação nas Configurações, escolhendo as linhas de serviço,
os serviços e com quantos dias de antecedência o aviso sai,
**para** que cada tipo de contrato comece a conversa de renovação no tempo certo.

### Contexto

- Hoje o aviso da renovação é fixo: 45 dias antes da data de fim, para os projetos da linha
  Projetos (US-0043).
- Pedido do Victor (04/12/2026): o alerta passa para a configuração do admin. O admin define as
  linhas de serviço, os serviços e a antecedência do aviso.

## Pontos em aberto (para o refino)

- O que vale para linha de serviço ou serviço sem regra: os 45 dias de hoje ou nenhum aviso?
- Mais de um aviso por regra (por exemplo, 90 e 45 dias)?
- Quem recebe: o GP do projeto, quem edita a Prospecção, o admin?
- A mudança vale para os projetos em andamento ou só para os novos?
- Linhas Governo e Fomento, que hoje renovam em épicos próprios: entram?
