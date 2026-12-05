# US-0100 — Oportunidades no lugar de Prospecção, e o título pela empresa

- **Status:** A fazer
- **Tipo:** história
- **Prontidão:** NÃO REFINADA
- **Módulo:** Comercial
- **Pedida por / em:** Victor Couto, 05/12/2026
- **Aprovada por / em:** —
- **Relacionadas:** US-0091 (serviço ao qualificar), US-0043 (renovação), ADR-0040

## Descrição

**Como** pessoa do comercial,
**quero** que o quadro se chame Oportunidades em todo lugar e que cada card mostre a empresa, o
serviço e o nome da Oportunidade quando houver,
**para** não confundir Prospecção com Oportunidades e distinguir duas Oportunidades do mesmo cliente.

## Decisões (Victor Couto)

1. (05/12/2026) "Oportunidades" em tudo que a pessoa vê: título da página, endereço
   (`/comercial/oportunidades`, com o antigo redirecionando), textos da tela, ajuda e a fala do chat.
   Nomes internos (capacidades, tabelas) ficam.
2. (05/12/2026) Título: sempre a empresa; abaixo, o serviço (quando escolhido) e o nome da
   Oportunidade, quando ela for identificada. Vale para o mesmo cliente com mais de uma Oportunidade.

## Contexto

- O menu já diz "Oportunidades"; o endereço, alguns textos (busca, métricas, seções) e o chat dizem
  "Prospecção".
- Hoje o card mostra o nome próprio da Oportunidade, se preenchido, ou a empresa
  (`opportunityName`, `src/types/prospect.ts`).
- Em 05/12/2026: 72 Oportunidades abertas na Origami, 71 empresas, 1 empresa com duas; 6 com nome
  próprio.
