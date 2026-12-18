-- D-49 fase 1 (H-38, P-45b): leitura administrativa só para quem precisa.
--
-- Hoje logs, scopus_val_log e profiles têm SELECT USING (true): qualquer conta logada (docente,
-- capes) lê a auditoria inteira (e-mail e nome de quem fez cada ação) e o e-mail e o papel de todas
-- as contas. O front só lê esses dados na tela de usuários (gestão) e o próprio perfil no login.
--
--   * logs:           só suporte e coordenador leem (decisão do PO; o auxiliar perde a leitura).
--                     A gravação (logs_insert_authenticated) não muda.
--   * scopus_val_log: só a gestão (scopus_val_log_staff_all, ALL para is_admin_staff, já existe).
--   * profiles:       a própria linha, mais suporte, coordenador e auxiliar.
--
-- Não afeta: funções SECURITY DEFINER (get_user_role, get_user_docente_id, alterar_papel, ...) e as
-- Edge Functions, que leem profiles com a chave de serviço. A política projetos_discentes_all_staff
-- consulta só a linha do próprio usuário em profiles, que continua legível.
-- Idempotente: pode ser reaplicada.

DROP POLICY IF EXISTS logs_select_all ON public.logs;
DROP POLICY IF EXISTS logs_select_gestao ON public.logs;
CREATE POLICY logs_select_gestao ON public.logs
  FOR SELECT TO authenticated
  USING (public.get_user_role() IN ('suporte', 'coordenador'));

DROP POLICY IF EXISTS scopus_val_log_select_all ON public.scopus_val_log;

DROP POLICY IF EXISTS profiles_select_all_authenticated ON public.profiles;
DROP POLICY IF EXISTS profiles_select_propria_ou_gestao ON public.profiles;
CREATE POLICY profiles_select_propria_ou_gestao ON public.profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_staff());
