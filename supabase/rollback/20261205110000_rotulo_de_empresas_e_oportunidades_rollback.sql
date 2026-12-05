-- Rollback de 20261205110000_rotulo_de_empresas_e_oportunidades.sql (US-0100).
-- Volta o rótulo e a descrição de 15/09/2026. Só texto: nenhum acesso muda.

UPDATE public.capabilities AS c
SET label = v.label, description = v.description
FROM (VALUES
  ('prospeccao:ler', 'Ler a prospecção',
   'Vê o pipeline de prospecção (/comercial/prospeccao): empresas e contatos frios, as '
   'atividades registradas e as métricas de cadência. Não dá acesso a valor de negócio.'),
  ('prospeccao:editar', 'Editar a prospecção',
   'Cria e edita empresas e contatos de prospecção, registra atividades, descarta um '
   'contato e converte um contato qualificado em oportunidade.')
) AS v(key, label, description)
WHERE c.key = v.key;
