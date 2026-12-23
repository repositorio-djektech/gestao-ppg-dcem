-- Projeto de pesquisa em uma ou mais linhas de pesquisa (D-50, H-39).
--
-- Até aqui o projeto tinha uma linha só (projetos_pesquisa.linha_pesquisa_id, migração 20261122120000).
-- A coordenação pediu que o projeto possa ficar em várias linhas. O vínculo vira N:N, no mesmo desenho de
-- docentes_linhas.
--
-- Escopo: só projetos. Publicações, patentes, orientações, iniciação, eventos, impacto social e produção
-- técnica continuam com uma linha (coluna linha_pesquisa_id).
--
-- Dados: cada linha_pesquisa_id já gravada em projetos_pesquisa é copiada para projetos_linhas. A coluna
-- antiga NÃO é apagada nem alterada (fica como legado, sem uso na tela); remover só depois da conferência
-- em produção. Nada é apagado.
--
-- Permissão (a mesma de quem edita o projeto, D-27): suporte, coordenador e auxiliar (is_admin_staff) e o
-- docente que coordena o projeto (projetos_pesquisa.coordenador_id). Participante só visualiza. Leitura
-- aberta aos autenticados (produção acadêmica, D-49 item 3).
--
-- Idempotente.

CREATE TABLE IF NOT EXISTS public.projetos_linhas (
  id BIGSERIAL PRIMARY KEY,
  projeto_id BIGINT NOT NULL REFERENCES public.projetos_pesquisa(id) ON DELETE CASCADE,
  linha_id BIGINT NOT NULL REFERENCES public.linhas_pesquisa(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_projetos_linhas UNIQUE (projeto_id, linha_id)
);

CREATE INDEX IF NOT EXISTS idx_projetos_linhas_projeto_id ON public.projetos_linhas (projeto_id);
CREATE INDEX IF NOT EXISTS idx_projetos_linhas_linha_id ON public.projetos_linhas (linha_id);

ALTER TABLE public.projetos_linhas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "projetos_linhas_select" ON public.projetos_linhas;
CREATE POLICY "projetos_linhas_select" ON public.projetos_linhas
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "projetos_linhas_insert" ON public.projetos_linhas;
CREATE POLICY "projetos_linhas_insert" ON public.projetos_linhas
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.projetos_pesquisa pp
        WHERE pp.id = projetos_linhas.projeto_id
          AND pp.coordenador_id = public.get_user_docente_id()
      )
    )
  );

DROP POLICY IF EXISTS "projetos_linhas_delete" ON public.projetos_linhas;
CREATE POLICY "projetos_linhas_delete" ON public.projetos_linhas
  FOR DELETE TO authenticated
  USING (
    public.is_admin_staff() OR (
      public.get_user_role() = 'docente'
      AND public.get_user_docente_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.projetos_pesquisa pp
        WHERE pp.id = projetos_linhas.projeto_id
          AND pp.coordenador_id = public.get_user_docente_id()
      )
    )
  );

-- Sem política de UPDATE: o vínculo só nasce e morre (a chave única impede duplicata).

-- Cópia dos vínculos atuais (uma linha por projeto), sem tocar na coluna antiga.
INSERT INTO public.projetos_linhas (projeto_id, linha_id)
SELECT p.id, p.linha_pesquisa_id
FROM public.projetos_pesquisa p
WHERE p.linha_pesquisa_id IS NOT NULL
ON CONFLICT (projeto_id, linha_id) DO NOTHING;

COMMENT ON TABLE public.projetos_linhas IS
  'Vínculo N:N projeto de pesquisa <-> linha de pesquisa (D-50, H-39). projetos_pesquisa.linha_pesquisa_id é legado.';
