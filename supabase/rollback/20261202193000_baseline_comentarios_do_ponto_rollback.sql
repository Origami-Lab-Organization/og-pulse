-- Rollback de 20261202193000: tira os comentários de catálogo do ponto (produção não
-- tinha nenhum deles antes da US-0077). Sem BEGIN/COMMIT próprio.

COMMENT ON TABLE public.time_adjustment_requests IS NULL;
COMMENT ON TABLE public.time_tracking_period_locks IS NULL;
COMMENT ON COLUMN public.time_entries.selfie_path IS NULL;
COMMENT ON COLUMN public.time_tracking_settings.exigir_selfie IS NULL;
COMMENT ON TABLE public.time_punch_face_profiles IS NULL;
COMMENT ON COLUMN public.time_punch_face_profiles.descriptor IS NULL;
COMMENT ON COLUMN public.time_punch_face_profiles.consentimento_versao IS NULL;
COMMENT ON COLUMN public.time_entries.face_match_status IS NULL;
COMMENT ON COLUMN public.time_tracking_settings.exigir_reconhecimento_facial IS NULL;
COMMENT ON COLUMN public.time_adjustment_requests.data_fim IS NULL;
COMMENT ON FUNCTION public.apply_absence_period(uuid, uuid, date, date, text) IS NULL;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202193000';
