-- D-60 (H-37): coordenador (titular e adjunto) também usa "Esqueceu a senha?".
--
-- Causa: solicitar_reset_senha() só abria pedido para docente e auxiliar; o pedido do coordenador
-- era descartado em silêncio e não aparecia para o suporte nem para o coordenador adjunto.
--
-- Muda em relação a D-48:
--   * conta com papel coordenador pede, recebe senha provisória (do suporte ou de outro coordenador)
--     e é obrigada a trocá-la (até a troca, get_user_role() devolve 'senha_pendente');
--   * quem está com a própria senha pendente não gera senha para ninguém.
-- Conta de suporte continua fora do fluxo. Não altera nem apaga dados. Idempotente.

CREATE OR REPLACE FUNCTION public.solicitar_reset_senha(p_identificador text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ident     text := btrim(coalesce(p_identificador, ''));
  v_email     text;
  v_cpf       text;
  v_user      uuid;
  v_pedido_id uuid;
BEGIN
  IF char_length(v_ident) < 3 OR char_length(v_ident) > 254 THEN
    RETURN;
  END IF;

  IF position('@' IN v_ident) > 0 THEN
    v_email := lower(v_ident);
    SELECT p.user_id INTO v_user
      FROM public.profiles p
      LEFT JOIN auth.users u ON u.id = p.user_id
      LEFT JOIN public.docentes_dados_pessoais d ON d.docente_id = p.docente_id
     WHERE p.role IN ('docente', 'auxiliar', 'coordenador')
       AND v_email IN (lower(btrim(coalesce(p.email, ''))),
                       lower(btrim(coalesce(u.email, ''))),
                       lower(btrim(coalesce(d.email, ''))))
     ORDER BY (v_email IN (lower(btrim(coalesce(p.email, ''))),
                           lower(btrim(coalesce(u.email, ''))))) DESC,
              p.created_at, p.user_id
     LIMIT 1;
  ELSE
    v_cpf := regexp_replace(v_ident, '\D', '', 'g');
    IF char_length(v_cpf) <> 11 THEN
      RETURN;
    END IF;
    SELECT p.user_id INTO v_user
      FROM public.profiles p
      JOIN public.docentes_dados_pessoais d ON d.docente_id = p.docente_id
     WHERE regexp_replace(coalesce(d.cpf, ''), '\D', '', 'g') = v_cpf
       AND p.role IN ('docente', 'auxiliar', 'coordenador')
     LIMIT 1;
  END IF;

  IF v_user IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.pedidos_reset_senha (user_id)
  VALUES (v_user)
  ON CONFLICT (user_id) WHERE status = 'aberto' DO NOTHING
  RETURNING id INTO v_pedido_id;

  IF v_pedido_id IS NOT NULL THEN
    -- Sem usuário na auditoria: quem pediu não está autenticado. Grava a conta, nunca o texto digitado.
    INSERT INTO public.logs (acao, entidade, entidade_id, detalhes)
    VALUES ('criar', 'pedidos_reset_senha', v_pedido_id::text,
            jsonb_build_object('operacao', 'reset_senha_solicitado', 'alvo', v_user));
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.solicitar_reset_senha(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_reset_senha(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.validar_senha_provisoria(p_autor uuid, p_alvo uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_autor public.profiles%ROWTYPE;
  v_alvo  public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_autor FROM public.profiles WHERE user_id = p_autor;
  IF NOT FOUND OR v_autor.role NOT IN ('suporte', 'coordenador')
     OR v_autor.senha_provisoria_em IS NOT NULL THEN
    RAISE EXCEPTION 'Somente suporte e coordenador geram senha provisória' USING ERRCODE = '42501';
  END IF;

  IF p_autor = p_alvo THEN
    RAISE EXCEPTION 'Não é possível gerar senha provisória para a própria conta' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_alvo FROM public.profiles WHERE user_id = p_alvo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado' USING ERRCODE = 'PT404';
  END IF;

  IF v_alvo.role NOT IN ('docente', 'auxiliar', 'coordenador') THEN
    RAISE EXCEPTION 'Contas de suporte e de avaliador não recebem senha provisória' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.validar_senha_provisoria(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  IF v_pendente IS NOT NULL AND v_role <> 'suporte' THEN
    RETURN 'senha_pendente';
  END IF;
  IF v_role = 'docente' AND public.docentes_login_fechado() THEN
    IF coalesce(v_avaliador, false) THEN
      RETURN 'capes';
    END IF;
    RETURN 'docente_bloqueado';
  END IF;
  RETURN v_role;
END;
$function$;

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

  -- Suporte nunca fica em troca obrigatória; a promoção a coordenador também limpa a marca.
  v_promocao := NEW.role IN ('suporte', 'coordenador') AND NEW.role IS DISTINCT FROM OLD.role;
  IF NEW.role = 'suporte' OR v_promocao THEN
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
