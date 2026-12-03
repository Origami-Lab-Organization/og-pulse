-- US-0043 (02/12/2026) — parte 3: concluir no projeto, com os entregáveis, e reabrir.
--
-- 1. `validate_project_completion` (gatilho de `projects`, última versão em 20260922120000) ganha
--    duas regras e passa a falar com a tela (PU001, mensagemParaUsuario):
--    - a data de conclusão fica entre o início do projeto e hoje (a futura já era recusada);
--    - projeto da linha Projetos (`projeto_no_encerramento_com_renovacao`) só entra em Concluído com
--      os três entregáveis de encerramento. Arquivar (status `cancelled`) não é concluir e não pede.
--    O resto continua igual: data obrigatória, cronograma cadastrado e todo concluído, status
--    `completed` e a data apagada ao sair de Concluído.
-- 2. `concluir_projeto(projeto, data)`: o "Concluir projeto" da página do projeto, para o GP do
--    projeto ou o admin. A data de conclusão é outra coisa que a data de fim, que não muda.
-- 3. `reabrir_projeto(projeto)`: só com `projeto:reabrir`. O projeto volta ao Encerramento — grava a
--    fase antiga `results_presentation`, que o quadro e o cabeçalho já mostram como Encerramento,
--    qualquer que seja a data de fim —, sem data de conclusão. Entregáveis e decisão de renovação
--    ficam como estavam.
--
-- Compatibilidade: o front em produção conclui pelo arrasto (UPDATE direto). Com esta migration
-- aplicada antes do merge, o arrasto continua valendo para projeto fora da linha Projetos e é recusado,
-- com a frase do PU001, para o da linha Projetos sem os entregáveis.
--
-- Rollback: supabase/rollback/20261203112000_concluir_e_reabrir_projeto_rollback.sql

-- Os entregáveis que faltam, por extenso, na ordem da tela. Vazio = nada falta.
CREATE OR REPLACE FUNCTION public.entregaveis_que_faltam(p_project_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(string_agg(t.nome, ', ' ORDER BY t.ordem), '')
    FROM (VALUES (1, 'resultados', 'apresentação dos resultados'), (2, 'value_book', 'value book'), (3, 'case', 'case interno'))
         AS t(ordem, tipo, nome)
   WHERE NOT EXISTS (
     SELECT 1 FROM public.project_entregaveis_encerramento e
      WHERE e.project_id = p_project_id AND e.tipo = t.tipo);
$$;

REVOKE ALL ON FUNCTION public.entregaveis_que_faltam(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.entregaveis_que_faltam(uuid) TO authenticated;

-- Cronograma: cadastrado e todo concluído (regra de 20260518000000, mantida).
CREATE OR REPLACE FUNCTION public.exigir_cronograma_concluido(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total_milestones integer;
  pending_milestones integer;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE status IS DISTINCT FROM 'completed')
    INTO total_milestones, pending_milestones
    FROM public.project_milestones
   WHERE project_id = p_project_id;

  IF total_milestones = 0 THEN
    RAISE EXCEPTION 'Projeto não pode ser concluído: cronograma não cadastrado.' USING ERRCODE = 'PU001';
  END IF;
  IF pending_milestones > 0 THEN
    RAISE EXCEPTION 'Projeto não pode ser concluído: existem etapas do cronograma pendentes.' USING ERRCODE = 'PU001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.exigir_cronograma_concluido(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_project_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Entrando em Concluído, ou trocando a data de conclusão. IF, e não expressão: em INSERT não há OLD.
  v_entrando boolean := true;
  v_data_nova boolean := true;
  v_faltam text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_entrando := OLD.portfolio_stage IS DISTINCT FROM 'completed';
    v_data_nova := v_entrando OR NEW.completed_date IS DISTINCT FROM OLD.completed_date;
  END IF;

  IF NEW.portfolio_stage = 'completed' THEN
    IF NEW.completed_date IS NULL THEN
      RAISE EXCEPTION 'Informe a data real de conclusão para concluir o projeto.' USING ERRCODE = 'PU001';
    END IF;
    IF NEW.completed_date > CURRENT_DATE THEN
      RAISE EXCEPTION 'A data real de conclusão não pode ser futura.' USING ERRCODE = 'PU001';
    END IF;
    -- Só para a data nova: projeto concluído antes desta regra não trava ao ser editado.
    IF v_data_nova AND NEW.completed_date < NEW.start_date THEN
      RAISE EXCEPTION 'A data de conclusão não pode ser anterior ao início do projeto.' USING ERRCODE = 'PU001';
    END IF;

    PERFORM public.exigir_cronograma_concluido(NEW.id);

    IF v_entrando AND NEW.status IS DISTINCT FROM 'cancelled' AND public.projeto_no_encerramento_com_renovacao(NEW.id) THEN
      v_faltam := public.entregaveis_que_faltam(NEW.id);
      IF v_faltam <> '' THEN
        RAISE EXCEPTION 'Para concluir, faltam os entregáveis de encerramento: %. Conclua pelo projeto.', v_faltam
          USING ERRCODE = 'PU001';
      END IF;
    END IF;

    NEW.status = 'completed';
  ELSIF TG_OP = 'UPDATE'
    AND OLD.portfolio_stage = 'completed'
    AND NEW.portfolio_stage IS DISTINCT FROM 'completed' THEN
    NEW.completed_date = NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- O gatilho continua o mesmo (BEFORE INSERT OR UPDATE OF portfolio_stage, completed_date).

CREATE OR REPLACE FUNCTION public.concluir_projeto(p_project_id uuid, p_data date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Este projeto já está concluído.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Conclua o planejamento antes de concluir o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data de conclusão não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;

  -- O gatilho confere a data, o cronograma e os entregáveis.
  UPDATE public.projects
     SET portfolio_stage = 'completed', status = 'completed', completed_date = p_data
   WHERE id = p.id;
END;
$$;

REVOKE ALL ON FUNCTION public.concluir_projeto(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_projeto(uuid, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.reabrir_projeto(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(p.tenant_id);
  IF NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:reabrir') THEN
    RAISE EXCEPTION 'Só o admin reabre o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage IS DISTINCT FROM 'completed' OR p.status = 'cancelled' THEN
    RAISE EXCEPTION 'Só projeto concluído pode ser reaberto.' USING ERRCODE = 'PU001';
  END IF;

  -- `results_presentation` é mostrada como Encerramento; o gatilho apaga a data de conclusão.
  UPDATE public.projects
     SET portfolio_stage = 'results_presentation', status = 'active'
   WHERE id = p.id;
END;
$$;

REVOKE ALL ON FUNCTION public.reabrir_projeto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reabrir_projeto(uuid) TO authenticated;
