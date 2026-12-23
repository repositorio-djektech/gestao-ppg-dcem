-- Fix (H-37, D-48): o pedido de "Esqueceu a senha?" por E-MAIL não chegava à coordenação.
--
-- Causa: a busca por e-mail só olhava profiles.email (o e-mail de LOGIN). Quando o docente digitava o
-- e-mail do cadastro (docentes_dados_pessoais.email, que em parte das contas é outro endereço), nada
-- casava e a função saía em silêncio, sem abrir pedido. O CPF funcionava porque casa com
-- docentes_dados_pessoais.cpf via profiles.docente_id.
--
-- Correção: o e-mail informado casa com QUALQUER um destes (sem diferenciar maiúsculas/minúsculas):
--   1. profiles.email e auth.users.email (e-mail de login);
--   2. docentes_dados_pessoais.email do docente vinculado à conta (e-mail do cadastro).
-- Se mais de uma conta casar, vale a que casa pelo e-mail de login; depois a mais antiga.
-- Continua valendo tudo o mais da D-48: só docente e auxiliar, sem senha provisória pendente, um
-- pedido aberto por conta, resposta sempre igual exista a conta ou não, texto digitado nunca gravado.
-- Idempotente: pode ser reaplicada.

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
     WHERE p.role IN ('docente', 'auxiliar')
       AND p.senha_provisoria_em IS NULL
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
$function$;

REVOKE ALL ON FUNCTION public.solicitar_reset_senha(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_reset_senha(text) TO anon, authenticated;
