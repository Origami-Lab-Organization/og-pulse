# US-0073 — Alertas configuráveis

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Épico:** Configurações do admin e conta nova (ADR-0058)
- **Pedida por / em:** Victor Couto, 01/12/2026, ao aprovar a releitura das Configurações
- **Relacionadas:** US-0066 (lembretes de timesheet no fuso da empresa)

## Descrição

**Como** admin,
**quero** configurar num lugar só todos os alertas automáticos do Pulse,
**para** decidir o que sai, quando e para quem, sem depender de suporte.

### Contexto

A releitura das Configurações criou Configurações › Alertas: os lembretes de timesheet se
configuram ali (dia, horário, ligado), e os outros avisos aparecem num mapa com quando saem e
para quem, sempre ligados: NF a emitir e pagamento previsto (Projetos), fechamento do ponto e
ajustes parados (Ponto eletrônico), mudança em empresa acompanhada e empresa para retomar
(Comercial), lembretes do Meu Kanban.

## Decisões pendentes

- Quais avisos ganham liga/desliga, horário e destinatários por conta, e em que ordem.
- Os crons dos avisos de NF, ponto e comercial rodam em horário fixo (UTC); passam para o fuso da
  empresa, como os de timesheet?
- Canal além da notificação no sistema (e-mail, Teams)?

## Contexto técnico

- Avisos e de onde saem (PROVADO, 01/12/2026): `notify-installment-alerts` (08:00 UTC),
  `notify-time-tracking-reminders` (09:00 UTC), `company-watch` (10:00 UTC),
  `avisar_empresas_para_retomar()` (11:00 UTC), `notify-personal-kanban-reminders` (a cada minuto),
  `enviar_lembretes_de_timesheet()` (a cada 15 minutos, no fuso da empresa).
- Os três primeiros são Edge Functions: o deploy pela CLI deu 403 em 30/11/2026.
