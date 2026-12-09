-- D-46 (H-35): o ingresso e a conclusão do discente valem para a orientação de mestrado/doutorado.
--
-- Origem: relato do docente Euler. Ao editar o ingresso/conclusão em Discentes, o início/término da
-- orientação não mudava e era preciso redigitar em Orientações. Os Indicadores CAPES leem só
-- `orientacoes`, então a data corrigida só no discente nunca chegava ao cálculo.
--
-- Fonte única: `discentes.data_ingresso` e `discentes.ano_conclusao` (AAAA-MM, D-29).
--   data_ingresso  -> orientacoes.inicio   (ingresso vazio ou inválido NÃO apaga o início)
--   ano_conclusao  -> orientacoes.fim      (vazio limpa o término; valor inválido não propaga)
--
-- Alcance (todas as condições):
--   - orientação do mesmo discente e do mesmo curso (orientacoes.tipo = discentes.tipo_curso),
--     só Mestrado e Doutorado (D-44: Graduação/IC/IT/IE e Pós-Doutorado ficam de fora);
--   - não cancelada (preserva a orientação encerrada do orientador anterior, D-23/P-19);
--   - orientação principal: flag_orientador_principal ou docente = orientador do discente
--     (coorientações não mudam).
--
-- Efeitos em cadeia, pelos gatilhos que já existem em `orientacoes`:
--   - trg_orientacoes_derivar_status recalcula o status a partir do término (D-29);
--   - trg_orientacoes_sincroniza_egresso cria o egresso quando o término já foi atingido (D-35).
--
-- SECURITY DEFINER: a RLS de `orientacoes` só deixa o docente editar as orientações dele, e quem edita o
-- discente pode ser o coordenador, o auxiliar ou outro docente. O gatilho vale para qualquer tela
-- (Discentes, Lacunas), para o import do Lattes e para SQL.
--
-- Sem laço: nenhum gatilho de `orientacoes` escreve em `discentes`. O gatilho só dispara quando
-- ingresso ou conclusão realmente mudam (a tela envia o formulário inteiro a cada gravação).
--
-- Esta migração só cria a função e o gatilho. Atualizar as orientações que já existem é uma etapa à
-- parte, com prévia: supabase/scripts/20261209_h35_datas_orientacoes_de_discentes.sql.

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
  v_n integer := 0;
BEGIN
  SELECT * INTO d FROM public.discentes WHERE id = p_discente_id;
  IF NOT FOUND OR d.tipo_curso IS NULL OR d.tipo_curso NOT IN ('Mestrado', 'Doutorado') THEN
    RETURN 0;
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
     AND o.tipo = d.tipo_curso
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

-- Função interna: chamada pelo gatilho e pelo script de atualização (papel de administrador do banco).
-- Não fica exposta ao cliente.
REVOKE ALL ON FUNCTION public.propagar_datas_discente_orientacao(bigint, boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.trg_discentes_cascata_datas_orientacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.propagar_datas_discente_orientacao(NEW.id, true);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_discentes_cascata_datas_orientacao ON public.discentes;
CREATE TRIGGER trg_discentes_cascata_datas_orientacao
  AFTER UPDATE OF data_ingresso, ano_conclusao ON public.discentes
  FOR EACH ROW
  WHEN (
    OLD.data_ingresso IS DISTINCT FROM NEW.data_ingresso
    OR OLD.ano_conclusao IS DISTINCT FROM NEW.ano_conclusao
  )
  EXECUTE FUNCTION public.trg_discentes_cascata_datas_orientacao();
