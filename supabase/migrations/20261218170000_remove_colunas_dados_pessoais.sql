-- D-49 fase 2, passo 4 (H-38, P-45b): fecha de vez a leitura aberta dos dados pessoais.
--
-- Remove as colunas antigas CPF, e-mail e SIAPE de docentes e CPF de discentes, junto com a
-- sincronização transitória do passo 1. Depois disto, o dado só existe em docentes_dados_pessoais e
-- discentes_dados_pessoais, onde a RLS limita a leitura (gestão, o próprio docente e o orientador).
--
-- ESTA MIGRAÇÃO APAGA DADOS (as colunas antigas). Por isso:
--   1. só roda com o front do passo 2 no ar (ele já não lê nem grava as colunas antigas);
--   2. faz backup das colunas em tabelas _bkp_d49_* (RLS ligada, sem política e sem permissão para
--      anon e authenticated: só o dono do banco lê). Conferir a contagem e, passado o período de
--      observação, apagar com:  DROP TABLE public._bkp_d49_docentes_dados, public._bkp_d49_discentes_cpf;
--   3. aborta, sem mudar nada, se existir dado nas colunas antigas sem linha na tabela nova (seria
--      perda de dado) ou se o backup não tiver a mesma contagem da origem.
--
-- Também reescreve o que ainda lia as colunas antigas:
--   * solicitar_reset_senha (pedido por CPF no "Esqueceu a senha?") passa a achar o docente em
--     docentes_dados_pessoais;
--   * trg_discentes_cpf_informado: na criação o indicador nasce falso e só sobe pelo gatilho da
--     tabela nova (a coluna cpf deixa de existir).
--
-- Idempotente: reaplicar depois de aplicada não faz nada (as colunas já não existem).

-- 1. Guardas e backup (só enquanto as colunas antigas existirem) ------------------------------------
DO $guarda$
DECLARE
  v_perdidos     bigint;
  v_origem       bigint;
  v_copia        bigint;
  v_tem_doc      boolean := EXISTS (SELECT 1 FROM information_schema.columns
                                     WHERE table_schema = 'public' AND table_name = 'docentes'
                                       AND column_name = 'cpf');
  v_tem_dis      boolean := EXISTS (SELECT 1 FROM information_schema.columns
                                     WHERE table_schema = 'public' AND table_name = 'discentes'
                                       AND column_name = 'cpf');
BEGIN
  IF v_tem_doc THEN
    EXECUTE $q$
      SELECT count(*) FROM public.docentes d
       WHERE (btrim(coalesce(d.cpf, '')) <> '' OR btrim(coalesce(d.email, '')) <> ''
              OR btrim(coalesce(d.siape, '')) <> '')
         AND NOT EXISTS (SELECT 1 FROM public.docentes_dados_pessoais p WHERE p.docente_id = d.id)
    $q$ INTO v_perdidos;
    IF v_perdidos > 0 THEN
      RAISE EXCEPTION 'Abortado: % docente(s) com dado pessoal nas colunas antigas e sem linha em docentes_dados_pessoais.', v_perdidos;
    END IF;

    IF to_regclass('public._bkp_d49_docentes_dados') IS NULL THEN
      EXECUTE $q$
        CREATE TABLE public._bkp_d49_docentes_dados AS
        SELECT id AS docente_id, cpf, email, siape, now() AS copiado_em
          FROM public.docentes
         WHERE btrim(coalesce(cpf, '')) <> '' OR btrim(coalesce(email, '')) <> ''
            OR btrim(coalesce(siape, '')) <> ''
      $q$;
    END IF;
    EXECUTE $q$
      SELECT count(*) FROM public.docentes
       WHERE btrim(coalesce(cpf, '')) <> '' OR btrim(coalesce(email, '')) <> ''
          OR btrim(coalesce(siape, '')) <> ''
    $q$ INTO v_origem;
    SELECT count(*) INTO v_copia FROM public._bkp_d49_docentes_dados;
    IF v_copia < v_origem THEN
      RAISE EXCEPTION 'Abortado: backup de docentes incompleto (% de %).', v_copia, v_origem;
    END IF;
  END IF;

  IF v_tem_dis THEN
    EXECUTE $q$
      SELECT count(*) FROM public.discentes d
       WHERE btrim(coalesce(d.cpf, '')) <> ''
         AND NOT EXISTS (SELECT 1 FROM public.discentes_dados_pessoais p WHERE p.discente_id = d.id)
    $q$ INTO v_perdidos;
    IF v_perdidos > 0 THEN
      RAISE EXCEPTION 'Abortado: % discente(s) com CPF na coluna antiga e sem linha em discentes_dados_pessoais.', v_perdidos;
    END IF;

    IF to_regclass('public._bkp_d49_discentes_cpf') IS NULL THEN
      EXECUTE $q$
        CREATE TABLE public._bkp_d49_discentes_cpf AS
        SELECT id AS discente_id, cpf, now() AS copiado_em
          FROM public.discentes
         WHERE btrim(coalesce(cpf, '')) <> ''
      $q$;
    END IF;
    EXECUTE $q$SELECT count(*) FROM public.discentes WHERE btrim(coalesce(cpf, '')) <> ''$q$
      INTO v_origem;
    SELECT count(*) INTO v_copia FROM public._bkp_d49_discentes_cpf;
    IF v_copia < v_origem THEN
      RAISE EXCEPTION 'Abortado: backup de discentes incompleto (% de %).', v_copia, v_origem;
    END IF;
  END IF;
END
$guarda$;

-- Backups fechados: só o dono do banco lê (sem política e sem permissão para a API).
DO $bkp$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['_bkp_d49_docentes_dados', '_bkp_d49_discentes_cpf'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
      EXECUTE format(
        'COMMENT ON TABLE public.%I IS %L', t,
        'Backup das colunas antigas de dados pessoais antes do passo 4 (D-49, H-38). Apagar depois do período de observação.');
    END IF;
  END LOOP;
END
$bkp$;

-- 2. Sincronização transitória do passo 1 ------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_docentes_dados_legado ON public.docentes;
DROP TRIGGER IF EXISTS trg_discentes_dados_legado ON public.discentes;
DROP FUNCTION IF EXISTS public.trg_docentes_dados_legado();
DROP FUNCTION IF EXISTS public.trg_discentes_dados_legado();

-- 3. Indicador "tem CPF": sem a coluna cpf, nasce falso e sobe pelo gatilho da tabela nova ----------
CREATE OR REPLACE FUNCTION public.trg_discentes_cpf_informado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.cpf_informado := false;
  ELSIF auth.uid() IS NOT NULL
        AND coalesce(current_setting('ppg.cpf_informado', true), '') <> '1' THEN
    NEW.cpf_informado := OLD.cpf_informado;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_discentes_cpf_informado() FROM PUBLIC, anon, authenticated;

-- 4. "Esqueceu a senha?" por CPF passa a ler a tabela nova --------------------------------------------
CREATE OR REPLACE FUNCTION public.solicitar_reset_senha(p_identificador text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
      JOIN public.docentes_dados_pessoais d ON d.docente_id = p.docente_id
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
    INSERT INTO public.logs (acao, entidade, entidade_id, detalhes)
    VALUES ('criar', 'pedidos_reset_senha', v_pedido_id::text,
            jsonb_build_object('operacao', 'reset_senha_solicitado', 'alvo', v_user));
  END IF;
END;
$function$;

-- 5. Remove as colunas antigas (leva junto docentes_cpf_key) -----------------------------------------
ALTER TABLE public.docentes DROP COLUMN IF EXISTS cpf, DROP COLUMN IF EXISTS email,
  DROP COLUMN IF EXISTS siape;
ALTER TABLE public.discentes DROP COLUMN IF EXISTS cpf;
