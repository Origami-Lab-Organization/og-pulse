-- Rollback da US-0101 (20261205120000_oportunidade_do_cliente.sql). As Oportunidades já abertas
-- continuam, só perdem a ligação com o projeto.

DROP FUNCTION IF EXISTS public.abrir_extensao_do_projeto(uuid, uuid, uuid, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.abrir_oportunidade_do_cliente(uuid, uuid, uuid, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.gravar_oportunidade_qualificada_do_cliente(uuid, uuid, uuid, uuid, text, text, text, text, text, text, uuid, uuid);
DROP FUNCTION IF EXISTS public.cliente_da_empresa(uuid);
DROP FUNCTION IF EXISTS public.relacao_de_cliente_da_empresa(uuid);

DROP INDEX IF EXISTS public.prospects_extensao_do_projeto_idx;
ALTER TABLE public.prospects DROP COLUMN IF EXISTS extensao_do_projeto_id;

NOTIFY pgrst, 'reload schema';
