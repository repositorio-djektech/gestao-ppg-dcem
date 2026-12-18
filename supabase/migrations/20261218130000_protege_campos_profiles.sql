-- P-45(a): fecha a escalada de papel pela própria linha de profiles.
--
-- Problema: a política profiles_update_own_or_staff deixa qualquer usuário logado dar UPDATE na
-- própria linha de profiles, inclusive na coluna role. Uma conta 'capes' (ou docente) podia virar
-- 'suporte' com um único UPDATE pela API. O auxiliar (is_admin_staff) também podia trocar o papel
-- de qualquer outra conta. Confirmado em produção, com conta fictícia, em transação revertida.
--
-- Correção: gatilho BEFORE UPDATE que, para quem chega pela API (auth.uid() não nulo), só deixa
-- mudar as colunas sensíveis nas mesmas condições que as regras do produto já pedem:
--   * role      -> só suporte e coordenador, e nunca na própria conta (D-45, igual a alterar_papel);
--   * docente_id -> suporte e coordenador em qualquer conta; auxiliar só em conta alheia
--                  (vincular docente é tarefa de gestão, não do próprio usuário);
--   * email     -> só suporte e coordenador, em conta alheia (solicitar_reset_senha usa o e-mail
--                  como chave de busca; o e-mail de login nasce no Auth);
--   * id, user_id, created_at -> imutáveis pela API.
-- Continuam livres para o dono da linha: name e demais campos de perfil. cargo segue com
-- trg_profiles_cargo; senha_provisoria_em segue com trg_profiles_senha_provisoria (D-48).
--
-- Quem NÃO passa por este gatilho: auth.uid() nulo, ou seja service_role (Edge Function
-- admin-usuarios), GoTrue (handle_new_user) e o SQL editor/migrations. alterar_papel e
-- definir_cargo (SECURITY DEFINER) rodam no contexto do chamador e continuam valendo as regras
-- delas; este gatilho só garante que a política da tabela não seja um atalho.
-- O nome ordena entre trg_profiles_cargo e trg_profiles_senha_provisoria de propósito: uma troca
-- de papel indevida é recusada antes de qualquer outra regra.
-- Idempotente: pode ser reaplicada.

CREATE OR REPLACE FUNCTION public.trg_profiles_protege_campos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_papel text;
  v_gestao boolean;
  v_propria boolean;
BEGIN
  -- Contexto sem usuário da API (service_role, GoTrue, SQL editor): regras próprias de cada caminho.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Identificação do perfil não pode ser alterada.' USING ERRCODE = '42501';
  END IF;

  v_papel := public.get_user_role();
  v_gestao := v_papel IN ('suporte', 'coordenador');
  v_propria := OLD.user_id = v_uid;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT v_gestao OR v_propria THEN
      RAISE EXCEPTION 'Sem permissão para alterar o papel desta conta.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.docente_id IS DISTINCT FROM OLD.docente_id THEN
    IF NOT (v_gestao OR (v_papel = 'auxiliar' AND NOT v_propria)) THEN
      RAISE EXCEPTION 'Sem permissão para alterar o docente vinculado a esta conta.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    IF NOT v_gestao OR v_propria THEN
      RAISE EXCEPTION 'Sem permissão para alterar o e-mail desta conta.' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_profiles_protege_campos() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_protege_campos ON public.profiles;
CREATE TRIGGER trg_profiles_protege_campos
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_profiles_protege_campos();
