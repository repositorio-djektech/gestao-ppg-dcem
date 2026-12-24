-- D-59: gerar senha provisória com outra ainda pendente não anota mais "senha_provisoria_trocada".
--
-- Antes: a Edge Function troca o hash no Auth e o gatilho de auth.users, vendo a marca anterior, a
-- limpava e registrava a troca em nome do usuário. Agora autorizar_senha_provisoria() avisa que a
-- próxima troca é a geração; o gatilho consome o aviso e não mexe na marca nem no registro.
-- O aviso vale 2 minutos: se a geração falhar, ele expira sozinho.
-- Não apaga nem altera dados existentes. Idempotente.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS senha_provisoria_gerando_em timestamptz;

COMMENT ON COLUMN public.profiles.senha_provisoria_gerando_em IS
  'Uso interno: senha provisória sendo gerada agora. Consumida pelo gatilho de auth.users.';

CREATE OR REPLACE FUNCTION public.trg_profiles_senha_provisoria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_promocao boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.senha_provisoria_em := NULL;
      NEW.senha_provisoria_gerando_em := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.senha_provisoria_gerando_em IS DISTINCT FROM OLD.senha_provisoria_gerando_em
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'A marca de geração de senha só muda pelo próprio sistema.' USING ERRCODE = '42501';
  END IF;

  v_promocao := NEW.role IN ('suporte', 'coordenador') AND NEW.role IS DISTINCT FROM OLD.role;
  IF NEW.role IN ('suporte', 'coordenador') THEN
    NEW.senha_provisoria_em := NULL;
  END IF;

  IF NEW.senha_provisoria_em IS DISTINCT FROM OLD.senha_provisoria_em
     AND NOT v_promocao
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'A marca de senha provisória só muda pela geração da senha ou pela troca de senha.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_profiles_senha_provisoria() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.autorizar_senha_provisoria(p_autor uuid, p_alvo uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.validar_senha_provisoria(p_autor, p_alvo);
  UPDATE public.profiles SET senha_provisoria_gerando_em = now() WHERE user_id = p_alvo;
END;
$$;

REVOKE ALL ON FUNCTION public.autorizar_senha_provisoria(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autorizar_senha_provisoria(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.trg_auth_senha_trocada()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_perfil public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_perfil FROM public.profiles
   WHERE user_id = NEW.id
     AND (senha_provisoria_em IS NOT NULL OR senha_provisoria_gerando_em IS NOT NULL);
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_perfil.senha_provisoria_gerando_em IS NOT NULL THEN
    UPDATE public.profiles SET senha_provisoria_gerando_em = NULL WHERE user_id = NEW.id;
    -- Troca feita pela geração da senha provisória: não é o usuário trocando.
    IF v_perfil.senha_provisoria_gerando_em > now() - interval '2 minutes' THEN
      RETURN NEW;
    END IF;
  END IF;

  IF v_perfil.senha_provisoria_em IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.profiles SET senha_provisoria_em = NULL WHERE user_id = NEW.id;

  INSERT INTO public.logs (user_id, user_email, user_nome, acao, entidade, entidade_id, detalhes)
  VALUES (NEW.id, v_perfil.email, v_perfil.name, 'editar', 'usuarios', NEW.id::text,
          jsonb_build_object('operacao', 'senha_provisoria_trocada'));
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_auth_senha_trocada() FROM PUBLIC, anon, authenticated;
