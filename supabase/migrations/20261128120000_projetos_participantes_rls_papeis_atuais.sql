-- Projetos de pesquisa: RLS de escrita de projetos_participantes para os papéis atuais (D-33, H-33).
--
-- A migração 20261010021810 recriou as políticas de INSERT, UPDATE e DELETE de
-- projetos_participantes só para os papéis 'admin' e 'editor', que não existem mais (hoje: suporte,
-- coordenador, auxiliar, docente, capes). Conferido em 28/11 em pg_policies: o banco de produção JÁ
-- está com a regra correta (alguém a ajustou fora das migrações), então esta migração não muda o
-- comportamento de produção. Ela existe para que o repositório reproduza o banco real (um banco novo
-- montado só pelas migrações ficaria com as políticas admin/editor e o import não gravaria o
-- docente como participante).
--
-- Regra restaurada (a mesma de publicacoes_docentes e das migrações 20260421000000/1):
-- coordenação, auxiliar e suporte (is_admin_staff) gravam qualquer linha; o docente grava apenas a
-- PRÓPRIA linha (ele se registra como participante; participante só visualiza o projeto, D-27).
--
-- Idempotente: pode ser aplicada mesmo que o banco real já tenha as políticas corretas.
-- Conferir antes, em pg_policies, qual definição está ativa em produção.

DROP POLICY IF EXISTS "projetos_participantes_insert" ON public.projetos_participantes;
CREATE POLICY "projetos_participantes_insert" ON public.projetos_participantes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND docente_id = public.get_user_docente_id()
    )
  );

DROP POLICY IF EXISTS "projetos_participantes_update" ON public.projetos_participantes;
CREATE POLICY "projetos_participantes_update" ON public.projetos_participantes
  FOR UPDATE TO authenticated
  USING (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND docente_id = public.get_user_docente_id()
    )
  )
  WITH CHECK (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND docente_id = public.get_user_docente_id()
    )
  );

DROP POLICY IF EXISTS "projetos_participantes_delete" ON public.projetos_participantes;
CREATE POLICY "projetos_participantes_delete" ON public.projetos_participantes
  FOR DELETE TO authenticated
  USING (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND docente_id = public.get_user_docente_id()
    )
  );
