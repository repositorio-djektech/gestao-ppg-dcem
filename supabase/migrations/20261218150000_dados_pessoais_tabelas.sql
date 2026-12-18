-- D-49 fase 2, passo 1 (H-38, P-45b): tabelas próprias para os dados pessoais.
--
-- Cria docentes_dados_pessoais (cpf, email, siape) e discentes_dados_pessoais (cpf), com RLS, copia
-- os valores atuais e mantém as tabelas novas em dia enquanto o front ainda grava nas colunas
-- antigas. NÃO apaga nem restringe nada nas tabelas docentes e discentes: a leitura das colunas
-- antigas só fecha no passo 4 (migração própria, depois que o front passar a usar as tabelas novas).
--
-- Quem lê e escreve (D-49):
--   * docentes_dados_pessoais: suporte, coordenador e auxiliar; o próprio docente, só a sua linha.
--     Docente com senha provisória ou login fechado (papel diferente de 'docente') não lê.
--   * discentes_dados_pessoais: suporte, coordenador e auxiliar; docente só dos discentes que ele
--     orienta. Coorientador e docente sem vínculo não leem. Docente insere o CPF de discente sem
--     orientador (como já pode inserir o discente), mas só lê e altera depois de ser o orientador.
--     Como ele não enxerga a linha sem ser o orientador, o front deve gravar sem pedir o retorno.
--   * apagar: só a gestão. Apagar o docente ou o discente apaga a linha (ON DELETE CASCADE).
--
-- discentes.cpf_informado: indicador aberto "tem CPF", para a lacuna discente_sem_cpf continuar
-- certa para quem não pode ler o número. Mantido por gatilho; a API não consegue alterá-lo.
--
-- Sincronização transitória (removida no passo 4): gatilhos em docentes e discentes copiam para as
-- tabelas novas qualquer mudança feita nas colunas antigas. Vazio em todas as colunas = sem linha.
-- Idempotente: pode ser reaplicada. A cópia inicial não sobrescreve linhas já existentes.

-- 1. Tabelas ----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.docentes_dados_pessoais (
  docente_id    bigint PRIMARY KEY REFERENCES public.docentes (id) ON DELETE CASCADE,
  cpf           text,
  email         text,
  siape         text,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.discentes_dados_pessoais (
  discente_id   bigint PRIMARY KEY REFERENCES public.discentes (id) ON DELETE CASCADE,
  cpf           text,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.docentes_dados_pessoais IS
  'CPF, e-mail e SIAPE do docente, fora da tabela aberta docentes (D-49, H-38). Lê a gestão e o próprio docente.';
COMMENT ON TABLE public.discentes_dados_pessoais IS
  'CPF do discente, fora da tabela aberta discentes (D-49, H-38). Lê a gestão e o orientador.';

-- 2. RLS --------------------------------------------------------------------------------------------
ALTER TABLE public.docentes_dados_pessoais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discentes_dados_pessoais ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.docentes_dados_pessoais FROM anon, authenticated;
REVOKE ALL ON TABLE public.discentes_dados_pessoais FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.docentes_dados_pessoais TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.discentes_dados_pessoais TO authenticated;

DROP POLICY IF EXISTS docentes_dados_select ON public.docentes_dados_pessoais;
DROP POLICY IF EXISTS docentes_dados_insert ON public.docentes_dados_pessoais;
DROP POLICY IF EXISTS docentes_dados_update ON public.docentes_dados_pessoais;
DROP POLICY IF EXISTS docentes_dados_delete ON public.docentes_dados_pessoais;

CREATE POLICY docentes_dados_select ON public.docentes_dados_pessoais
  FOR SELECT TO authenticated
  USING (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND docente_id = public.get_user_docente_id())
  );
CREATE POLICY docentes_dados_insert ON public.docentes_dados_pessoais
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND docente_id = public.get_user_docente_id())
  );
CREATE POLICY docentes_dados_update ON public.docentes_dados_pessoais
  FOR UPDATE TO authenticated
  USING (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND docente_id = public.get_user_docente_id())
  )
  WITH CHECK (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND docente_id = public.get_user_docente_id())
  );
CREATE POLICY docentes_dados_delete ON public.docentes_dados_pessoais
  FOR DELETE TO authenticated
  USING (public.is_admin_staff());

DROP POLICY IF EXISTS discentes_dados_select ON public.discentes_dados_pessoais;
DROP POLICY IF EXISTS discentes_dados_insert ON public.discentes_dados_pessoais;
DROP POLICY IF EXISTS discentes_dados_update ON public.discentes_dados_pessoais;
DROP POLICY IF EXISTS discentes_dados_delete ON public.discentes_dados_pessoais;

CREATE POLICY discentes_dados_select ON public.discentes_dados_pessoais
  FOR SELECT TO authenticated
  USING (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.discentes d
                     WHERE d.id = discente_id
                       AND d.docente_orientador_id = public.get_user_docente_id()))
  );
CREATE POLICY discentes_dados_insert ON public.discentes_dados_pessoais
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.discentes d
                     WHERE d.id = discente_id
                       AND (d.docente_orientador_id IS NULL
                            OR d.docente_orientador_id = public.get_user_docente_id())))
  );
CREATE POLICY discentes_dados_update ON public.discentes_dados_pessoais
  FOR UPDATE TO authenticated
  USING (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.discentes d
                     WHERE d.id = discente_id
                       AND d.docente_orientador_id = public.get_user_docente_id()))
  )
  WITH CHECK (
    public.is_admin_staff()
    OR (public.get_user_role() = 'docente'
        AND public.get_user_docente_id() IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.discentes d
                     WHERE d.id = discente_id
                       AND d.docente_orientador_id = public.get_user_docente_id()))
  );
CREATE POLICY discentes_dados_delete ON public.discentes_dados_pessoais
  FOR DELETE TO authenticated
  USING (public.is_admin_staff());

-- 3. Indicador aberto "tem CPF" ---------------------------------------------------------------------
ALTER TABLE public.discentes ADD COLUMN IF NOT EXISTS cpf_informado boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.discentes.cpf_informado IS
  'Indica que o discente tem CPF cadastrado, sem expor o número (D-49). Mantido por gatilho; a API não altera.';

-- Valor inicial a partir da coluna antiga (só o indicador; o CPF não é tocado).
UPDATE public.discentes SET cpf_informado = true
 WHERE btrim(coalesce(cpf, '')) <> '' AND cpf_informado IS DISTINCT FROM true;

-- Na criação o indicador vem do CPF da coluna antiga; depois, quem chega pela API não o altera.
-- O gatilho da tabela nova (abaixo) liga a exceção com a variável ppg.cpf_informado.
CREATE OR REPLACE FUNCTION public.trg_discentes_cpf_informado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.cpf_informado := btrim(coalesce(NEW.cpf, '')) <> '';
  ELSIF auth.uid() IS NOT NULL
        AND coalesce(current_setting('ppg.cpf_informado', true), '') <> '1' THEN
    NEW.cpf_informado := OLD.cpf_informado;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_discentes_cpf_informado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_discentes_cpf_informado ON public.discentes;
CREATE TRIGGER trg_discentes_cpf_informado
  BEFORE INSERT OR UPDATE ON public.discentes
  FOR EACH ROW EXECUTE FUNCTION public.trg_discentes_cpf_informado();

-- Linha nova, alterada ou apagada em discentes_dados_pessoais -> atualiza o indicador.
CREATE OR REPLACE FUNCTION public.trg_discentes_dados_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id bigint := CASE WHEN TG_OP = 'DELETE' THEN OLD.discente_id ELSE NEW.discente_id END;
  v_tem boolean := TG_OP <> 'DELETE' AND btrim(coalesce(NEW.cpf, '')) <> '';
BEGIN
  PERFORM set_config('ppg.cpf_informado', '1', true);
  UPDATE public.discentes SET cpf_informado = v_tem
   WHERE id = v_id AND cpf_informado IS DISTINCT FROM v_tem;
  PERFORM set_config('ppg.cpf_informado', '', true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_discentes_dados_flag() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_discentes_dados_flag ON public.discentes_dados_pessoais;
CREATE TRIGGER trg_discentes_dados_flag
  AFTER INSERT OR UPDATE OR DELETE ON public.discentes_dados_pessoais
  FOR EACH ROW EXECUTE FUNCTION public.trg_discentes_dados_flag();

-- 4. Cópia inicial (não sobrescreve o que já existir) -----------------------------------------------
INSERT INTO public.docentes_dados_pessoais (docente_id, cpf, email, siape)
SELECT id, nullif(btrim(cpf), ''), nullif(btrim(email), ''), nullif(btrim(siape), '')
  FROM public.docentes
 WHERE btrim(coalesce(cpf, '')) <> '' OR btrim(coalesce(email, '')) <> '' OR btrim(coalesce(siape, '')) <> ''
ON CONFLICT (docente_id) DO NOTHING;

INSERT INTO public.discentes_dados_pessoais (discente_id, cpf)
SELECT id, btrim(cpf)
  FROM public.discentes
 WHERE btrim(coalesce(cpf, '')) <> ''
ON CONFLICT (discente_id) DO NOTHING;

-- 5. Sincronização transitória a partir das colunas antigas (removida no passo 4) ---------------------
CREATE OR REPLACE FUNCTION public.trg_docentes_dados_legado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Só age quando a coluna antiga mudou de fato: um UPDATE que reenvia o mesmo valor não desfaz
  -- o que o front novo gravou direto na tabela nova.
  IF TG_OP = 'UPDATE' AND NEW.cpf IS NOT DISTINCT FROM OLD.cpf
     AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.siape IS NOT DISTINCT FROM OLD.siape THEN
    RETURN NULL;
  END IF;
  IF btrim(coalesce(NEW.cpf, '')) = '' AND btrim(coalesce(NEW.email, '')) = ''
     AND btrim(coalesce(NEW.siape, '')) = '' THEN
    DELETE FROM public.docentes_dados_pessoais WHERE docente_id = NEW.id;
  ELSE
    INSERT INTO public.docentes_dados_pessoais (docente_id, cpf, email, siape)
    VALUES (NEW.id, nullif(btrim(NEW.cpf), ''), nullif(btrim(NEW.email), ''), nullif(btrim(NEW.siape), ''))
    ON CONFLICT (docente_id) DO UPDATE
      SET cpf = EXCLUDED.cpf, email = EXCLUDED.email, siape = EXCLUDED.siape, atualizado_em = now();
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_docentes_dados_legado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_docentes_dados_legado ON public.docentes;
CREATE TRIGGER trg_docentes_dados_legado
  AFTER INSERT OR UPDATE OF cpf, email, siape ON public.docentes
  FOR EACH ROW EXECUTE FUNCTION public.trg_docentes_dados_legado();

CREATE OR REPLACE FUNCTION public.trg_discentes_dados_legado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.cpf IS NOT DISTINCT FROM OLD.cpf THEN
    RETURN NULL;
  END IF;
  IF btrim(coalesce(NEW.cpf, '')) = '' THEN
    DELETE FROM public.discentes_dados_pessoais WHERE discente_id = NEW.id;
  ELSE
    INSERT INTO public.discentes_dados_pessoais (discente_id, cpf)
    VALUES (NEW.id, btrim(NEW.cpf))
    ON CONFLICT (discente_id) DO UPDATE SET cpf = EXCLUDED.cpf, atualizado_em = now();
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_discentes_dados_legado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_discentes_dados_legado ON public.discentes;
CREATE TRIGGER trg_discentes_dados_legado
  AFTER INSERT OR UPDATE OF cpf ON public.discentes
  FOR EACH ROW EXECUTE FUNCTION public.trg_discentes_dados_legado();
