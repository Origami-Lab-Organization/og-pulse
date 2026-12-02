# US-0071 — Jornada como regra do timesheet e alerta de envio fora do esperado

- **Status:** Em refinamento
- **Tipo:** história
- **Prontidão:** NÃO PRONTA
- **Pedida por / em:** Victor Couto, refino da US-0066 parte 3, 01/12/2026
- **Relacionadas:** US-0066 (lembretes até enviar a semana)

## Descrição

**Como** gestor,
**quero** que o timesheet use a jornada de cada pessoa como referência e me avise quando a semana for
enviada abaixo ou acima do esperado,
**para** confiar nas horas que entram no custo dos projetos.

### Contexto

Na US-0066 (parte 3), o lembrete para quando a pessoa envia a semana com as horas esperadas (jornada ×
dias úteis, sem feriados, férias e ausências). O Victor pediu para validar, depois, se a jornada da
pessoa já é a regra de preenchimento no timesheet e se há alerta de envio abaixo ou acima do esperado.

## Decisões pendentes

- Levantar o comportamento atual: a jornada (`employees.jornada_diaria`) limita ou sugere o
  preenchimento? O envio abaixo do esperado é permitido?
- Alerta para quem: a pessoa, o gestor, os dois.
- Tolerância acima do esperado (horas extras) e relação com o Ponto Eletrônico.
