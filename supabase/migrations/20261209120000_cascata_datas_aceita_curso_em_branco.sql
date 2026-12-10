-- D-46 (H-35), complemento: a cascata também vale quando o discente está sem curso (`tipo_curso` em
-- branco).
--
-- Motivo: em produção, 38 dos discentes cadastrados estavam com `tipo_curso` vazio (muitos vieram do
-- cadastro antigo ou do Lattes). Para eles a função de 20261202120000 saía sem fazer nada, e a
-- alteração de ingresso/conclusão em Discentes continuava sem chegar à orientação, o mesmo defeito
-- que o docente Euler relatou.
--
-- Regra nova, só para `tipo_curso` vazio: o curso é o da própria orientação (Mestrado ou Doutorado),
-- desde que o discente tenha UM só curso entre as orientações não canceladas. Se tiver mestrado e
-- doutorado (aluno que continuou no programa), as datas do cadastro não dizem de qual curso são e nada
-- é propagado. Com `tipo_curso` preenchido, nada muda em relação à migração anterior.
--
-- Graduação (IC) e Pós-Doutorado continuam de fora (D-44).

CREATE OR REPLACE FUNCTION public.propagar_datas_discente_orientacao(
  p_discente_id bigint,
  p_limpar_fim boolean DEFAULT true
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d public.discentes%ROWTYPE;
  v_ini text;
  v_fim text;
  v_prop_ini boolean;
  v_prop_fim boolean;
  v_sem_curso boolean;
  v_cursos integer;
  v_n integer := 0;
BEGIN
  SELECT * INTO d FROM public.discentes WHERE id = p_discente_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  v_sem_curso := btrim(coalesce(d.tipo_curso, '')) = '';
  IF NOT v_sem_curso AND d.tipo_curso NOT IN ('Mestrado', 'Doutorado') THEN
    RETURN 0;
  END IF;

  IF v_sem_curso THEN
    SELECT count(DISTINCT o.tipo) INTO v_cursos
      FROM public.orientacoes o
     WHERE o.discente_id = d.id
       AND o.tipo IN ('Mestrado', 'Doutorado')
       AND coalesce(o.cancelado, false) IS FALSE
       AND o.status <> 'cancelado';
    IF v_cursos <> 1 THEN
      RETURN 0;
    END IF;
  END IF;

  v_ini := btrim(coalesce(d.data_ingresso, ''));
  v_fim := btrim(coalesce(d.ano_conclusao, ''));

  v_prop_ini := v_ini ~ '^\d{4}-(0[1-9]|1[0-2])$';
  -- Conclusão válida propaga; conclusão vazia limpa o término (a menos que p_limpar_fim = false)
  v_prop_fim := v_fim ~ '^\d{4}-(0[1-9]|1[0-2])$' OR (v_fim = '' AND p_limpar_fim);

  IF NOT v_prop_ini AND NOT v_prop_fim THEN
    RETURN 0;
  END IF;

  UPDATE public.orientacoes o
     SET inicio = CASE WHEN v_prop_ini THEN v_ini ELSE o.inicio END,
         fim = CASE WHEN v_prop_fim THEN v_fim ELSE o.fim END
   WHERE o.discente_id = d.id
     AND (
       (NOT v_sem_curso AND o.tipo = d.tipo_curso)
       OR (v_sem_curso AND o.tipo IN ('Mestrado', 'Doutorado'))
     )
     AND coalesce(o.cancelado, false) IS FALSE
     AND o.status <> 'cancelado'
     AND (
       o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id)
     )
     AND (
       (v_prop_ini AND coalesce(o.inicio, '') <> v_ini)
       OR (v_prop_fim AND coalesce(o.fim, '') <> v_fim)
     );

  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- CREATE OR REPLACE mantém as permissões, mas repete a revogação de 20261202130000 por segurança
-- (default privileges do Supabase dão EXECUTE a anon e authenticated).
REVOKE ALL ON FUNCTION public.propagar_datas_discente_orientacao(bigint, boolean)
  FROM PUBLIC, anon, authenticated;
