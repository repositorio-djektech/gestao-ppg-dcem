-- P-42 (D-43, D-44): conferência e limpeza dos dados já importados antes das correções do import
-- (relato do docente Euler, 27/11). SOMENTE LEITURA por padrão: tudo roda dentro de uma transação
-- terminada em ROLLBACK. Para aplicar uma correção, a coordenação confere a prévia, o
-- desenvolvedor descomenta o bloco desejado e troca o ROLLBACK final por COMMIT.
--
-- NÃO rodar em produção sem a confirmação da coordenação e sem backup (há dados pessoais reais).
-- Não imprime nomes nem CPF: só contagens e ids.
--
-- Passos:
--   A. Fichas de IC antigas (sem curso) que só têm iniciação: passam a ficha de GRADUAÇÃO (D-44).
--      Corrige a ficha "Titulado" sem curso criada pelo import antigo para quem só fez IC.
--   B. Mestrandos/doutorandos marcados Titulado pela IC do mesmo nome (candidatos, só relatório):
--      ficha de mestrado/doutorado Titulada cuja conclusão coincide com a de uma IC e que não tem
--      mestrado/doutorado concluído. A coordenação decide caso a caso.
--   C. Orientações de outro programa importadas antes da D-43 (só relatório): orientação de
--      mestrado/doutorado cujo texto de observações traz um curso que não é o P²CEM.
BEGIN;

-- A. Prévia: fichas sem curso que só têm iniciação ------------------------------------------------
CREATE TEMP TABLE _fichas_ic ON COMMIT DROP AS
SELECT d.id
FROM public.discentes d
WHERE coalesce(btrim(d.tipo_curso), '') = ''
  AND EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id
      AND public.ic_codigo_de_tipo_orientacao(o.tipo) IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id
      AND o.tipo IN ('Mestrado', 'Doutorado', 'Pós-Doutorado')
  );

SELECT 'A. fichas de IC sem curso (viram Graduação)' AS passo, count(*) AS n FROM _fichas_ic;

-- Aplicar (descomentar): só preenche o curso; não apaga nem muda status ou datas.
-- UPDATE public.discentes SET tipo_curso = 'Graduação'
--  WHERE id IN (SELECT id FROM _fichas_ic) AND coalesce(btrim(tipo_curso), '') = '';

-- B. Candidatos: mestrado/doutorado Titulado por causa de uma IC ---------------------------------
SELECT 'B. mestrado/doutorado Titulado sem orientação concluída do curso, com IC no mesmo mês' AS passo,
       count(*) AS n
FROM public.discentes d
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado')
  AND d.status = 'titulado'
  AND NOT EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id AND o.tipo = d.tipo_curso AND o.status = 'concluido'
  )
  AND EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id
      AND public.ic_codigo_de_tipo_orientacao(o.tipo) IS NOT NULL
      AND o.fim = d.ano_conclusao
  );

-- ids para a coordenação conferir (sem nomes)
SELECT d.id AS discente_id, d.tipo_curso, d.ano_conclusao
FROM public.discentes d
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado')
  AND d.status = 'titulado'
  AND NOT EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id AND o.tipo = d.tipo_curso AND o.status = 'concluido'
  )
  AND EXISTS (
    SELECT 1 FROM public.orientacoes o
    WHERE o.discente_id = d.id
      AND public.ic_codigo_de_tipo_orientacao(o.tipo) IS NOT NULL
      AND o.fim = d.ano_conclusao
  )
ORDER BY d.id;

-- C. Orientações de outro programa já importadas ---------------------------------------------------
-- O import antigo gravava "Curso: <nome>" no texto de observações. Candidatas: mestrado/doutorado
-- com curso informado que não contém "engenharia de materiais" nem as siglas do programa.
SELECT 'C. orientações M/D com curso que não é do P²CEM (candidatas a remover)' AS passo, count(*) AS n
FROM public.orientacoes o
WHERE o.tipo IN ('Mestrado', 'Doutorado', 'Pós-Doutorado')
  AND o.observacoes ~ 'Curso: '
  AND o.observacoes !~* '(engenharia de materiais|ppg-?dcem|dcem|p2cem)';

SELECT o.id AS orientacao_id, o.tipo, o.docente_id, o.discente_id, o.flag_orientador_principal
FROM public.orientacoes o
WHERE o.tipo IN ('Mestrado', 'Doutorado', 'Pós-Doutorado')
  AND o.observacoes ~ 'Curso: '
  AND o.observacoes !~* '(engenharia de materiais|ppg-?dcem|dcem|p2cem)'
ORDER BY o.id;

-- Remoção (descomentar SOMENTE após a coordenação conferir a lista C e com backup):
-- CREATE TABLE IF NOT EXISTS public._bkp_p42_orientacoes AS
--   SELECT * FROM public.orientacoes WHERE false;
-- INSERT INTO public._bkp_p42_orientacoes
--   SELECT o.* FROM public.orientacoes o
--    WHERE o.id IN (/* ids conferidos pela coordenação */);
-- DELETE FROM public.orientacoes WHERE id IN (/* ids conferidos pela coordenação */);
-- O discente (e o egresso) criado só por essa orientação deve ser revisado à parte: o script não
-- apaga fichas de discente nem egressos.

ROLLBACK;
