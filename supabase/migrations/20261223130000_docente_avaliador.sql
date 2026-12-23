-- H-42 (D-54): docentes avaliadores.
--
-- A coordenação marca docentes como avaliadores do processo. O docente CONTINUA com o papel
-- `docente`; a marca `profiles.avaliador` só acrescenta a vista ampla somente leitura na interface
-- (a leitura no banco já é aberta a autenticados, P-20). Não muda nenhuma política de escrita.
--
--   * profiles.avaliador: boolean, só vale para o papel docente (se o papel muda, a marca é limpa);
--   * só a função definir_avaliador() altera a marca, e só suporte e coordenador podem chamá-la;
--     ninguém marca a si mesmo nem outro por UPDATE direto (padrão de definir_cargo, D-39);
--   * fechamento anual (D-47): o avaliador NÃO é barrado no login (hook) e, enquanto o login dos
--     docentes está fechado, vale como 'capes' em get_user_role(): entra, lê tudo e não escreve
--     (o fechamento existe para congelar os dados em avaliação).
--
-- get_user_role() e hook_bloqueia_login_docentes() são reescritas a partir da definição que está em
-- PRODUÇÃO (inclui o caso 'senha_pendente', D-48); só acrescentam o tratamento do avaliador.
--
-- Reversão: restaurar get_user_role e hook_bloqueia_login_docentes pelas migrações
-- 20261218120000_reset_senha_pedidos.sql / 20261210120000_login_docentes_fechamento_anual.sql;
-- DROP FUNCTION public.definir_avaliador(uuid, boolean); DROP TRIGGER trg_profiles_avaliador ON
-- public.profiles; DROP FUNCTION public.trg_profiles_avaliador(); ALTER TABLE public.profiles
-- DROP COLUMN avaliador.
-- Idempotente: pode ser reaplicada.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avaliador boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.trg_profiles_avaliador()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- A marca só existe para o papel docente
  IF NEW.role::text IS DISTINCT FROM 'docente' THEN
    NEW.avaliador := false;
    RETURN NEW;
  END IF;

  -- Só a função definir_avaliador() (que liga a marca abaixo) altera a marca pela API.
  -- Sem usuário da API (service_role, SQL editor, migrações) vale a regra de cada caminho.
  IF auth.uid() IS NOT NULL
     AND NEW.avaliador IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.avaliador ELSE false END)
     AND coalesce(current_setting('ppg.definindo_avaliador', true), '') <> 'on' THEN
    RAISE EXCEPTION 'A marca de avaliador só pode ser alterada por quem coordena o programa.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_avaliador ON public.profiles;
CREATE TRIGGER trg_profiles_avaliador
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_profiles_avaliador();

CREATE OR REPLACE FUNCTION public.definir_avaliador(p_alvo uuid, p_avaliador boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_papel_alvo text;
BEGIN
  IF public.get_user_role() NOT IN ('suporte', 'coordenador') THEN
    RAISE EXCEPTION 'Sem permissão para definir avaliadores.' USING ERRCODE = '42501';
  END IF;
  IF p_avaliador IS NULL THEN
    RAISE EXCEPTION 'Valor inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT role::text INTO v_papel_alvo FROM public.profiles WHERE user_id = p_alvo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário inexistente.' USING ERRCODE = 'P0002';
  END IF;
  IF p_avaliador AND v_papel_alvo <> 'docente' THEN
    RAISE EXCEPTION 'A marca de avaliador vale só para quem tem o papel docente.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('ppg.definindo_avaliador', 'on', true);
  UPDATE public.profiles SET avaliador = p_avaliador WHERE user_id = p_alvo;
  PERFORM set_config('ppg.definindo_avaliador', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.definir_avaliador(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_avaliador(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_pendente timestamptz;
  v_avaliador boolean;
BEGIN
  SELECT role, senha_provisoria_em, avaliador INTO v_role, v_pendente, v_avaliador
    FROM public.profiles WHERE user_id = auth.uid();
  IF v_role IS NULL THEN
    RETURN 'capes';
  END IF;
  IF v_pendente IS NOT NULL AND v_role NOT IN ('suporte', 'coordenador') THEN
    RETURN 'senha_pendente';
  END IF;
  IF v_role = 'docente' AND public.docentes_login_fechado() THEN
    -- Avaliador entra no fechamento, mas só lê (como o papel capes)
    IF coalesce(v_avaliador, false) THEN
      RETURN 'capes';
    END IF;
    RETURN 'docente_bloqueado';
  END IF;
  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.hook_bloqueia_login_docentes(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_avaliador boolean;
BEGIN
  BEGIN
    SELECT role, avaliador INTO v_role, v_avaliador
      FROM public.profiles WHERE user_id = (event ->> 'user_id')::uuid;
    IF v_role = 'docente' AND NOT coalesce(v_avaliador, false) AND public.docentes_login_fechado() THEN
      RETURN jsonb_build_object(
        'error',
        jsonb_build_object(
          'http_code', 403,
          'message', 'O acesso dos docentes está fechado para a avaliação. Aguarde a liberação da coordenação.'
        )
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN event;
  END;
  RETURN event;
END;
$$;
