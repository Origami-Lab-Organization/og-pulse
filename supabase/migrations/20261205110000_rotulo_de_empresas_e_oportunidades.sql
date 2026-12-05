-- US-0100 — Perfis de acesso: "Empresas e oportunidades" no lugar de "prospecção".
--
-- Problema: o quadro se chama Oportunidades desde 09/10/2026, mas as duas capacidades que abrem o
-- Comercial ainda aparecem em Perfis de acesso como "Ler a prospecção" e "Editar a prospecção", com
-- uma descrição de 15/09/2026 que já não é verdade (fala em "contatos frios" e diz que não dá acesso
-- a valor, quando hoje a leitura mostra o valor estimado, o orçamento e o valor vendido).
--
-- Decisão (Victor Couto, 05/12/2026, decisão 4 da história): o grupo passa a "Empresas e
-- oportunidades" (rótulo do domínio, em `src/types/accessProfile.ts`) e as capacidades a "Ler
-- empresas e oportunidades" e "Editar empresas e oportunidades".
--
-- SÓ TEXTO: a chave (`prospeccao:ler`, `prospeccao:editar`), o domínio e quem tem cada capacidade
-- não mudam. Nenhum perfil, padrão ou exceção é tocado; ninguém ganha nem perde acesso.
--
-- Matriz: .harness/capability-matrix.md, seção "4. Pipeline e comercial".
-- Rollback: supabase/rollback/20261205110000_rotulo_de_empresas_e_oportunidades_rollback.sql

UPDATE public.capabilities AS c
SET label = v.label, description = v.description
FROM (VALUES
  ('prospeccao:ler', 'Ler empresas e oportunidades',
   'Vê o Comercial: Empresas, Oportunidades, Contatos e Métricas, com as atividades, o valor '
   'estimado, o orçamento vinculado e o valor vendido de cada Oportunidade.'),
  ('prospeccao:editar', 'Editar empresas e oportunidades',
   'Cria e edita empresas, contatos e Oportunidades, registra atividades e tarefas, e registra o '
   'Ganho, com o valor, e a Perda.')
) AS v(key, label, description)
WHERE c.key = v.key;
