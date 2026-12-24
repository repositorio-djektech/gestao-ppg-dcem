-- D-57 (H-44): vincular PESQUISADORES (pós-doutorado) a projetos de pesquisa.
--
-- Aditiva: cria uma tabela N:N, no mesmo desenho de projetos_linhas. Não altera nem apaga dado.
-- Leitura aberta a autenticados; escrita da gestão (is_admin_staff) e do docente que coordena o
-- projeto. O vínculo não entra em indicador nem em recondução (D-55).
-- Reversão: DROP TABLE public.projetos_pesquisadores. Idempotente.

CREATE TABLE IF NOT EXISTS public.projetos_pesquisadores (
  projeto_id BIGINT NOT NULL REFERENCES public.projetos_pesquisa(id) ON DELETE CASCADE,
  pesquisador_id BIGINT NOT NULL REFERENCES public.pesquisadores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projeto_id, pesquisador_id)
);

CREATE INDEX IF NOT EXISTS idx_projetos_pesquisadores_pesquisador
  ON public.projetos_pesquisadores (pesquisador_id);

ALTER TABLE public.projetos_pesquisadores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS projetos_pesquisadores_select ON public.projetos_pesquisadores;
CREATE POLICY projetos_pesquisadores_select ON public.projetos_pesquisadores
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS projetos_pesquisadores_insert ON public.projetos_pesquisadores;
CREATE POLICY projetos_pesquisadores_insert ON public.projetos_pesquisadores
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND EXISTS (
        SELECT 1 FROM public.projetos_pesquisa pp
        WHERE pp.id = projetos_pesquisadores.projeto_id
          AND pp.coordenador_id = public.get_user_docente_id()
      )
    )
  );

DROP POLICY IF EXISTS projetos_pesquisadores_delete ON public.projetos_pesquisadores;
CREATE POLICY projetos_pesquisadores_delete ON public.projetos_pesquisadores
  FOR DELETE TO authenticated
  USING (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND EXISTS (
        SELECT 1 FROM public.projetos_pesquisa pp
        WHERE pp.id = projetos_pesquisadores.projeto_id
          AND pp.coordenador_id = public.get_user_docente_id()
      )
    )
  );

-- Sem política de UPDATE: o vínculo só nasce e morre.
