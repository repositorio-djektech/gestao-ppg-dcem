-- D-49 (H-38): tira dos logs antigos o dado pessoal de docentes que o front gravava em claro.
--
-- Até 18/12/2026 o log de criar e editar docente guardava cpf, siape e email em `detalhes`, e o de
-- excluir docente guardava `docente_cpf`. Isso copiava para a tabela de logs o dado que a D-49 tirou
-- das tabelas abertas. O front já não grava mais esses valores (guarda só os nomes dos campos).
--
-- ESTA MIGRAÇÃO APAGA DADO, DE PROPÓSITO E SEM BACKUP: um backup recriaria a mesma cópia. Os valores
-- correntes seguem em docentes_dados_pessoais. O resto do log (quem, quando, ação, nome) fica, e cada
-- registro limpo recebe `dados_pessoais_removidos: true` para explicar a ausência.
-- Não mexe em `usuario_email_vinculado` (e-mail da conta, identificação de auditoria) nem na coluna
-- `user_email` (quem fez a ação).
--
-- Idempotente: depois de aplicada, não há mais o que limpar. Aborta se sobrar algum registro com
-- as chaves.

UPDATE public.logs
   SET detalhes = (detalhes - 'cpf' - 'siape' - 'email' - 'docente_cpf')
                  || jsonb_build_object('dados_pessoais_removidos', true)
 WHERE entidade = 'docentes'
   AND jsonb_typeof(detalhes) = 'object'
   AND detalhes ?| ARRAY['cpf', 'siape', 'email', 'docente_cpf'];

DO $confere$
DECLARE v_sobrou bigint;
BEGIN
  SELECT count(*) INTO v_sobrou
    FROM public.logs
   WHERE entidade = 'docentes'
     AND jsonb_typeof(detalhes) = 'object'
     AND detalhes ?| ARRAY['cpf', 'siape', 'email', 'docente_cpf'];
  IF v_sobrou > 0 THEN
    RAISE EXCEPTION 'Abortado: % log(s) de docentes ainda com dado pessoal em detalhes.', v_sobrou;
  END IF;
END
$confere$;
