-- D-45: o coordenador troca o papel de qualquer usuário, como o suporte técnico.
-- Antes (20261016164500) o coordenador só podia transformar docente em auxiliar.
--
-- Regras mantidas: ninguém altera o próprio papel; o papel novo precisa ser um dos cinco oficiais;
-- auxiliar, docente e avaliador externo (capes) não alteram papéis. O cargo de coordenador adjunto é
-- limpo pelo gatilho trg_profiles_cargo quando o papel deixa de ser coordenador (D-39).
--
-- Reversão: reaplicar a função de 20261016164500_etapa_a2_regras_acesso_alterar_papel.sql.

CREATE OR REPLACE FUNCTION public.alterar_papel(alvo_user_id uuid, novo_papel text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_uid uuid;
  v_caller_role text;
  v_target_profile public.profiles%ROWTYPE;
  v_updated_profile public.profiles%ROWTYPE;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  IF v_caller_uid = alvo_user_id THEN
    RAISE EXCEPTION 'Não é permitido alterar o próprio papel';
  END IF;

  IF novo_papel NOT IN ('suporte', 'coordenador', 'auxiliar', 'docente', 'capes') THEN
    RAISE EXCEPTION 'Papel inválido: %', novo_papel;
  END IF;

  SELECT * INTO v_target_profile FROM public.profiles WHERE user_id = alvo_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil de usuário não encontrado para user_id: %', alvo_user_id;
  END IF;

  v_caller_role := public.get_user_role();

  IF v_caller_role IN ('suporte', 'coordenador') THEN
    UPDATE public.profiles
    SET role = novo_papel
    WHERE user_id = alvo_user_id
    RETURNING * INTO v_updated_profile;
    RETURN v_updated_profile;
  ELSE
    RAISE EXCEPTION 'Permissão negada: seu papel (%) não pode alterar papéis de usuários', v_caller_role;
  END IF;
END;
$$;
