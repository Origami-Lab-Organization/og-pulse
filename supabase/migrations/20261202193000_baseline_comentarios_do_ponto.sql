-- US-0077: reaplica os comentários de catálogo do ponto que o baseline da migração para
-- o Supabase próprio (ADR-0026) registrou sem aplicar. As tabelas, colunas e funções
-- existem em produção (vieram pela migration consolidada do Lovable,
-- 20260717203954_08b53855-...), mas sem estes COMMENT ON (diff de catálogo de
-- 02/12/2026, .harness/docs/architecture/baseline-drift-2026-12.md).
--
-- Só metadado de catálogo, texto idêntico ao das migrations de origem (indicadas acima
-- de cada um). Idempotente: COMMENT ON sobrescreve.

-- 20260717090000_time_adjustment_requests.sql
COMMENT ON TABLE public.time_adjustment_requests IS 'Solicitações de ajuste de ponto e de hora extra, decididas só pelo admin (sem etapa de gestor).';

-- 20260717090100_time_tracking_period_locks.sql
COMMENT ON TABLE public.time_tracking_period_locks IS 'Fechamento mensal de jornada por tenant — bloqueia novas marcações/ajustes no período.';

-- 20260718090000_time_punch_selfie.sql
COMMENT ON COLUMN public.time_entries.selfie_path IS 'Path no bucket time-punch-selfies com a foto capturada na marcação (opcional).';

-- 20260718090000_time_punch_selfie.sql
COMMENT ON COLUMN public.time_tracking_settings.exigir_selfie IS 'Quando true, a UI exige a captura de selfie antes de confirmar a marcação (soft — falha de câmera não bloqueia o registro).';

-- 20260719090000_face_recognition.sql
COMMENT ON TABLE public.time_punch_face_profiles IS 'Descriptor facial (embedding) para verificação de identidade opcional no ponto. Dado biométrico — ver ADR-0009.';

-- 20260719090000_face_recognition.sql
COMMENT ON COLUMN public.time_punch_face_profiles.descriptor IS 'Array de 128 floats (face descriptor do face-api.js) — nunca a foto original.';

-- 20260719090000_face_recognition.sql
COMMENT ON COLUMN public.time_punch_face_profiles.consentimento_versao IS 'Versão do texto de consentimento aceito pelo colaborador (rastreabilidade LGPD).';

-- 20260719090000_face_recognition.sql
COMMENT ON COLUMN public.time_entries.face_match_status IS 'Resultado da verificação facial on-device: confirmado, não confirmado (revisar) ou sem verificação (sem perfil cadastrado).';

-- 20260719090000_face_recognition.sql
COMMENT ON COLUMN public.time_tracking_settings.exigir_reconhecimento_facial IS 'Quando true, a UI insiste na verificação facial — mas nunca bloqueia o registro de ponto por falha de reconhecimento.';

-- 20260720090000_vacation_medical_leave_ponto.sql
COMMENT ON COLUMN public.time_adjustment_requests.data_fim IS 'Fim do período (férias/atestado). Nulo para ajuste_ponto/hora_extra, que são de um único dia.';

-- 20260721090000_falta_ponto.sql
COMMENT ON FUNCTION public.apply_absence_period(uuid, uuid, date, date, text) IS 'Marca um período como férias/atestado (neutro) ou falta (debita jornada_diaria do banco de horas, com cascata para dias posteriores já calculados).';
