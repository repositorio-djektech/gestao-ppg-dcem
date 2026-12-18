-- D-48 (H-37): "Esqueceu a senha?" com fila de pedidos e senha provisória gerada pela coordenação.
--
-- Fluxo:
--   1. Na tela de login a pessoa informa e-mail ou CPF (sem estar autenticada).
--   2. solicitar_reset_senha() abre um pedido para a coordenação, mas só para conta de DOCENTE ou
--      AUXILIAR sem senha provisória pendente. A resposta é sempre a mesma, exista a conta ou não.
--   3. Suporte e coordenador veem o pedido em "Pedidos de senha" e geram a senha provisória pela
--      Edge Function definir-senha-provisoria (autorizar -> trocar a senha no Auth -> marcar).
--      Marcar encerra o pedido como "atendido". Também podem "dispensar" o pedido.
--   4. Com a marca profiles.senha_provisoria_em preenchida, get_user_role() devolve 'senha_pendente'
--      (papel que nenhuma política reconhece): a conta NÃO GRAVA nada até trocar a senha. A leitura
--      NÃO é bloqueada por esta migração: hoje as 37 tabelas têm SELECT liberado a qualquer usuário
--      logado (validado em 18/12/2026), com ou sem marca. O que impede a navegação é o guard do
--      front. Só a troca de senha no Auth (gatilho em auth.users) limpa a marca.
--
-- Decisões:
--  * Um pedido aberto por conta (índice único parcial): repetir o pedido não enche a fila.
--  * Só suporte e coordenador leem a fila (RLS); ninguém altera pela API (sem política de escrita);
--    mudança de estado só pelas funções abaixo.
--  * Suporte e coordenação não usam senha provisória (nunca ficam sem acesso, como na D-47).
--  * A senha nunca entra no banco em texto nem na auditoria.
--  * Hoje QUALQUER usuário logado pode dar UPDATE na própria linha de profiles (política
--    profiles_update_own_or_staff). Por isso a marca ganha um gatilho que a torna imutável pela API.
-- Idempotente: pode ser reaplicada.

-- 1. Marca de senha provisória ----------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS senha_provisoria_em timestamptz;

COMMENT ON COLUMN public.profiles.senha_provisoria_em IS
  'Instante em que suporte ou coordenador geraram uma senha provisória. Preenchida = troca obrigatória e conta sem acesso a dados. Limpa pelo gatilho de auth.users ao trocar a senha.';

-- 2. Papel inerte enquanto a senha for provisória ----------------------------------------------------
-- Mantém a definição em produção (D-47) e só acrescenta o caso da senha pendente. Suporte e
-- coordenador ficam de fora: a coordenação nunca fica sem acesso. Efeito: as políticas de escrita
-- (todas casam o papel, exceto logs INSERT) deixam de valer para a conta pendente.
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
BEGIN
  SELECT role, senha_provisoria_em INTO v_role, v_pendente
    FROM public.profiles WHERE user_id = auth.uid();
  IF v_role IS NULL THEN
    RETURN 'capes';
  END IF;
  IF v_pendente IS NOT NULL AND v_role NOT IN ('suporte', 'coordenador') THEN
    RETURN 'senha_pendente';
  END IF;
  IF v_role = 'docente' AND public.docentes_login_fechado() THEN
    RETURN 'docente_bloqueado';
  END IF;
  RETURN v_role;
END;
$$;

-- 3. A marca é imutável pela API ----------------------------------------------------------------------
-- auth.uid() é nulo para service_role (Edge Function), para o serviço de Auth (gatilho de troca de
-- senha) e para o SQL do painel; nesses casos a mudança passa. Quem chama pela API (usuário logado,
-- inclusive suporte e coordenador) não altera a marca, exceto ao promover a conta a suporte ou
-- coordenador, que nunca ficam em troca obrigatória.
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
    END IF;
    RETURN NEW;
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

DROP TRIGGER IF EXISTS trg_profiles_senha_provisoria ON public.profiles;
CREATE TRIGGER trg_profiles_senha_provisoria
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_profiles_senha_provisoria();

-- 4. Trocar a senha encerra a fase provisória ------------------------------------------------------------
-- Dispara quando o hash muda. Gerar a senha provisória também muda o hash, mas a marca só é gravada
-- depois (marcar_senha_provisoria), então nesse caso não há o que limpar nem o que auditar.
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
   WHERE user_id = NEW.id AND senha_provisoria_em IS NOT NULL;
  IF NOT FOUND THEN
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

DROP TRIGGER IF EXISTS on_auth_user_senha_trocada ON auth.users;
CREATE TRIGGER on_auth_user_senha_trocada
  AFTER UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW
  WHEN (OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password)
  EXECUTE FUNCTION public.trg_auth_senha_trocada();

-- 5. Fila de pedidos ------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pedidos_reset_senha (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.profiles (user_id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'atendido', 'dispensado')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  encerrado_em  timestamptz,
  encerrado_por uuid REFERENCES public.profiles (user_id) ON DELETE SET NULL,
  CONSTRAINT pedidos_reset_senha_encerramento_coerente
    CHECK ((status = 'aberto') = (encerrado_em IS NULL))
);

COMMENT ON TABLE public.pedidos_reset_senha IS
  'Pedidos de "esqueceu a senha" aguardando suporte ou coordenação gerar uma senha provisória (H-37, D-48). Guarda só a conta, nunca o texto digitado.';

CREATE UNIQUE INDEX IF NOT EXISTS pedidos_reset_senha_um_aberto_por_conta
  ON public.pedidos_reset_senha (user_id) WHERE status = 'aberto';
CREATE INDEX IF NOT EXISTS pedidos_reset_senha_created_at_idx
  ON public.pedidos_reset_senha (created_at DESC);
CREATE INDEX IF NOT EXISTS pedidos_reset_senha_encerrado_por_idx
  ON public.pedidos_reset_senha (encerrado_por);

ALTER TABLE public.pedidos_reset_senha ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pedidos_reset_senha_select ON public.pedidos_reset_senha;
CREATE POLICY pedidos_reset_senha_select ON public.pedidos_reset_senha
  FOR SELECT TO authenticated
  USING (public.get_user_role() IN ('suporte', 'coordenador'));

-- Sem política de INSERT/UPDATE/DELETE: tudo passa pelas funções SECURITY DEFINER abaixo.
REVOKE ALL ON TABLE public.pedidos_reset_senha FROM anon, authenticated;
GRANT SELECT ON TABLE public.pedidos_reset_senha TO authenticated;

-- 6. Pedir (pública: a pessoa não consegue entrar) ---------------------------------------------------------
-- Aceita e-mail ou CPF. Entrada fora do formato e conta que não pode receber senha provisória saem em
-- silêncio, com a mesma resposta de sucesso: ninguém descobre quem está cadastrado.
CREATE OR REPLACE FUNCTION public.solicitar_reset_senha(p_identificador text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ident     text := btrim(coalesce(p_identificador, ''));
  v_cpf       text;
  v_user      uuid;
  v_pedido_id uuid;
BEGIN
  IF char_length(v_ident) < 3 OR char_length(v_ident) > 254 THEN
    RETURN;
  END IF;

  IF position('@' IN v_ident) > 0 THEN
    SELECT p.user_id INTO v_user
      FROM public.profiles p
     WHERE lower(p.email) = lower(v_ident)
       AND p.role IN ('docente', 'auxiliar')
       AND p.senha_provisoria_em IS NULL
     LIMIT 1;
  ELSE
    v_cpf := regexp_replace(v_ident, '\D', '', 'g');
    IF char_length(v_cpf) <> 11 THEN
      RETURN;
    END IF;
    SELECT p.user_id INTO v_user
      FROM public.profiles p
      JOIN public.docentes d ON d.id = p.docente_id
     WHERE regexp_replace(coalesce(d.cpf, ''), '\D', '', 'g') = v_cpf
       AND p.role IN ('docente', 'auxiliar')
       AND p.senha_provisoria_em IS NULL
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
$$;

REVOKE ALL ON FUNCTION public.solicitar_reset_senha(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_reset_senha(text) TO anon, authenticated;

-- 7. Dispensar (só suporte e coordenador) -------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispensar_pedido_reset_senha(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_alvo uuid;
  v_perfil public.profiles%ROWTYPE;
BEGIN
  IF public.get_user_role() NOT IN ('suporte', 'coordenador') THEN
    RAISE EXCEPTION 'Somente suporte e coordenador dispensam pedidos de senha'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.pedidos_reset_senha
     SET status = 'dispensado', encerrado_em = now(), encerrado_por = v_uid
   WHERE id = p_id AND status = 'aberto'
  RETURNING user_id INTO v_alvo;

  IF v_alvo IS NULL THEN
    RAISE EXCEPTION 'Pedido não encontrado ou já encerrado' USING ERRCODE = 'PT404';
  END IF;

  SELECT * INTO v_perfil FROM public.profiles WHERE user_id = v_uid;
  INSERT INTO public.logs (user_id, user_email, user_nome, acao, entidade, entidade_id, detalhes)
  VALUES (v_uid, v_perfil.email, v_perfil.name, 'editar', 'pedidos_reset_senha', p_id::text,
          jsonb_build_object('operacao', 'reset_senha_dispensado', 'alvo', v_alvo));
END;
$$;

REVOKE ALL ON FUNCTION public.dispensar_pedido_reset_senha(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispensar_pedido_reset_senha(uuid) TO authenticated;

-- 8. Regras de quem gera senha provisória para quem (única fonte) -----------------------------------------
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
  IF NOT FOUND OR v_autor.role NOT IN ('suporte', 'coordenador') THEN
    RAISE EXCEPTION 'Somente suporte e coordenador geram senha provisória' USING ERRCODE = '42501';
  END IF;

  IF p_autor = p_alvo THEN
    RAISE EXCEPTION 'Não é possível gerar senha provisória para a própria conta' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_alvo FROM public.profiles WHERE user_id = p_alvo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado' USING ERRCODE = 'PT404';
  END IF;

  IF v_alvo.role NOT IN ('docente', 'auxiliar') THEN
    RAISE EXCEPTION 'Só contas de docente e auxiliar recebem senha provisória' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.validar_senha_provisoria(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- 9. Funções chamadas pela Edge Function (somente service_role) ---------------------------------------------
CREATE OR REPLACE FUNCTION public.autorizar_senha_provisoria(p_autor uuid, p_alvo uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.validar_senha_provisoria(p_autor, p_alvo);
END;
$$;

CREATE OR REPLACE FUNCTION public.marcar_senha_provisoria(p_autor uuid, p_alvo uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_autor public.profiles%ROWTYPE;
BEGIN
  PERFORM public.validar_senha_provisoria(p_autor, p_alvo);

  UPDATE public.profiles SET senha_provisoria_em = now() WHERE user_id = p_alvo;

  -- A senha antiga deixa de valer em qualquer aparelho já conectado.
  DELETE FROM auth.sessions WHERE user_id = p_alvo;

  -- O pedido de "esqueceu a senha" desta conta, se houver, está atendido.
  UPDATE public.pedidos_reset_senha
     SET status = 'atendido', encerrado_em = now(), encerrado_por = p_autor
   WHERE user_id = p_alvo AND status = 'aberto';

  SELECT * INTO v_autor FROM public.profiles WHERE user_id = p_autor;

  -- Quem definiu e para quem. Nunca a senha.
  INSERT INTO public.logs (user_id, user_email, user_nome, acao, entidade, entidade_id, detalhes)
  VALUES (p_autor, v_autor.email, v_autor.name, 'editar', 'usuarios', p_alvo::text,
          jsonb_build_object('operacao', 'senha_provisoria_definida', 'alvo', p_alvo));
END;
$$;

REVOKE ALL ON FUNCTION public.autorizar_senha_provisoria(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marcar_senha_provisoria(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autorizar_senha_provisoria(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.marcar_senha_provisoria(uuid, uuid) TO service_role;
