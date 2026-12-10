-- D-47 (H-36): fechamento anual do login dos docentes.
--
-- Todo ano, em 31/12 às 23:59:59 (America/Sao_Paulo), o login dos usuários `docente` fecha e só a
-- coordenação acessa o sistema para a avaliação. O coordenador (ou o suporte) reabre pelo switch do
-- header; ao reabrir, o sistema grava o PRÓXIMO 31/12 23:59:59, então o fechamento seguinte é
-- automático.
--
-- O estado é um INSTANTE, não um job: `ppg_configuracoes.docentes_liberados_ate`. Docente fechado =
-- agora >= esse instante. Nada precisa rodar à meia-noite, e o corte vale no segundo exato.
--
-- Camadas (nenhuma depende de o front obedecer):
--   1. get_user_role() devolve 'docente_bloqueado' para o docente com o login fechado. Nenhuma policy
--      de docente casa com esse valor, então até um JWT ainda válido perde leitura/escrita na hora.
--   2. Auth Hook custom_access_token (hook_bloqueia_login_docentes): recusa login e renovação de token
--      do docente. A função é criada aqui; HABILITAR no painel é passo manual (Authentication > Hooks).
--      Falha liberando: qualquer erro devolve o evento intacto, para o hook nunca trancar a coordenação.
--   3. Edge Functions respondem 403 ao docente fechado (supabase/functions/_shared/auth.ts).
--
-- Só `docente` é afetado. suporte, coordenador, auxiliar e capes entram sempre.

-- 1. Estado ---------------------------------------------------------------------------------------
-- Valor inicial: o primeiro fechamento (31/12/2026 23:59:59, horário de Brasília).
ALTER TABLE public.ppg_configuracoes
  ADD COLUMN IF NOT EXISTS docentes_liberados_ate timestamptz NOT NULL DEFAULT '2026-12-31 23:59:59-03',
  ADD COLUMN IF NOT EXISTS docentes_liberados_por uuid,
  ADD COLUMN IF NOT EXISTS docentes_liberados_em timestamptz;

INSERT INTO public.ppg_configuracoes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2. Função interna: o login dos docentes está fechado? -------------------------------------------
-- Sem linha de configuração não fecha (falha liberando).
CREATE OR REPLACE FUNCTION public.docentes_login_fechado()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT now() >= c.docentes_liberados_ate FROM public.ppg_configuracoes c WHERE c.id = 1),
    false
  )
$$;

REVOKE ALL ON FUNCTION public.docentes_login_fechado() FROM PUBLIC, anon, authenticated;

-- 3. Camada RLS: papel inerte para o docente fechado ------------------------------------------------
-- Mantém a definição que está em produção (papel do perfil, 'capes' se não houver perfil) e só
-- acrescenta o caso do docente fechado. Verificado em produção: nenhuma policy usa negação sobre
-- get_user_role() (<>, NOT IN), então 'docente_bloqueado' não ganha acesso por exclusão.
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE user_id = auth.uid();
  IF v_role IS NULL THEN
    RETURN 'capes';
  END IF;
  IF v_role = 'docente' AND public.docentes_login_fechado() THEN
    RETURN 'docente_bloqueado';
  END IF;
  RETURN v_role;
END;
$$;

-- 4. Estado para as telas (a tela de login consulta ANTES de haver sessão) ----------------------------
-- Devolve só o estado do fechamento (nenhum dado pessoal) e a hora do servidor, para o cliente não
-- depender do relógio do computador.
CREATE OR REPLACE FUNCTION public.login_docentes_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'liberado', coalesce(now() < c.docentes_liberados_ate, true),
    'libera_ate', c.docentes_liberados_ate,
    'agora', now()
  )
  FROM (SELECT 1) base
  LEFT JOIN public.ppg_configuracoes c ON c.id = 1
$$;

REVOKE ALL ON FUNCTION public.login_docentes_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_docentes_status() TO anon, authenticated;

-- 5. Liberar o login dos docentes (switch do header) --------------------------------------------------
-- Só suporte e coordenador. Se já está liberado, não muda nada. Se está fechado, libera até o
-- próximo 31/12 23:59:59 (America/Sao_Paulo): o do ano corrente, ou o do ano seguinte se esse instante
-- já passou.
CREATE OR REPLACE FUNCTION public.liberar_login_docentes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ate timestamptz;
  v_novo timestamptz;
  v_ano integer;
BEGIN
  IF public.get_user_role() NOT IN ('suporte', 'coordenador') THEN
    RAISE EXCEPTION 'Apenas suporte e coordenador podem liberar o login dos docentes'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.ppg_configuracoes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
  SELECT docentes_liberados_ate INTO v_ate FROM public.ppg_configuracoes WHERE id = 1 FOR UPDATE;

  IF now() >= v_ate THEN
    v_ano := extract(year FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::integer;
    v_novo := make_timestamptz(v_ano, 12, 31, 23, 59, 59, 'America/Sao_Paulo');
    IF v_novo <= now() THEN
      v_novo := make_timestamptz(v_ano + 1, 12, 31, 23, 59, 59, 'America/Sao_Paulo');
    END IF;

    UPDATE public.ppg_configuracoes
       SET docentes_liberados_ate = v_novo,
           docentes_liberados_por = auth.uid(),
           docentes_liberados_em = now(),
           updated_at = now()
     WHERE id = 1;
  END IF;

  RETURN public.login_docentes_status();
END;
$$;

REVOKE ALL ON FUNCTION public.liberar_login_docentes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.liberar_login_docentes() TO authenticated;

-- 6. Auth Hook: custom_access_token --------------------------------------------------------------------
-- Roda a cada emissão de token (login e renovação). Recusa o docente com o login fechado; todo o
-- resto passa. Qualquer erro devolve o evento intacto (falha liberando).
-- HABILITAR no painel: Authentication > Hooks > Custom Access Token > função
-- public.hook_bloqueia_login_docentes.
CREATE OR REPLACE FUNCTION public.hook_bloqueia_login_docentes(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  BEGIN
    SELECT role INTO v_role FROM public.profiles WHERE user_id = (event ->> 'user_id')::uuid;
    IF v_role = 'docente' AND public.docentes_login_fechado() THEN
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

REVOKE ALL ON FUNCTION public.hook_bloqueia_login_docentes(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hook_bloqueia_login_docentes(jsonb) TO supabase_auth_admin;
