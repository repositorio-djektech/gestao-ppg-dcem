-- H-35 (D-46): atualiza as orientações que JÁ existem conforme o ingresso e a conclusão dos discentes.
-- A migração 20261202120000 só vale para edições futuras; este script cobre o que já está gravado
-- (inclui os casos da P-33: início igual ao término e orientação sem término).
--
-- PRÉVIA POR PADRÃO: tudo roda dentro de uma transação terminada em ROLLBACK, então rodar o script
-- inteiro mostra os números reais sem gravar nada. Para aplicar, a coordenação confere a prévia e o
-- desenvolvedor troca o ROLLBACK final por COMMIT.
--
-- NÃO rodar em produção sem a confirmação da coordenação e sem backup (há dados pessoais reais).
-- Não imprime nome nem CPF: só ids, tipo de curso e datas (AAAA-MM).
--
-- Regra aplicada (a mesma do gatilho, via public.propagar_datas_discente_orientacao):
--   - só Mestrado/Doutorado, orientação principal, não cancelada, do mesmo curso do discente;
--   - ingresso válido -> início; conclusão válida -> término;
--   - diferente do gatilho: aqui o término NÃO é limpo quando o discente não tem conclusão
--     (o término previsto que a coordenação já digitou não se perde; esses casos só aparecem na prévia C).
--
-- Efeito em cadeia (D-35): orientação cujo novo término já foi atingido vira "concluída" e o gatilho
-- cria o egresso que faltar. A etapa D mostra quantos egressos nascem.
BEGIN;

-- A. Divergências que serão corrigidas --------------------------------------------------------------
CREATE TEMP TABLE _div ON COMMIT DROP AS
SELECT o.id AS orientacao_id, d.id AS discente_id, d.tipo_curso,
       o.inicio, d.data_ingresso, o.fim, d.ano_conclusao
FROM public.orientacoes o
JOIN public.discentes d ON d.id = o.discente_id
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado')
  AND o.tipo = d.tipo_curso
  AND coalesce(o.cancelado, false) IS FALSE
  AND o.status <> 'cancelado'
  AND (o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id))
  AND (
    (btrim(coalesce(d.data_ingresso, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
       AND coalesce(o.inicio, '') <> btrim(d.data_ingresso))
    OR (btrim(coalesce(d.ano_conclusao, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
       AND coalesce(o.fim, '') <> btrim(d.ano_conclusao))
  );

SELECT 'A. orientações a corrigir' AS etapa, tipo_curso,
       count(*) AS total,
       count(*) FILTER (WHERE coalesce(inicio, '') <> btrim(coalesce(data_ingresso, ''))
                          AND btrim(coalesce(data_ingresso, '')) ~ '^\d{4}-\d{2}$') AS muda_inicio,
       count(*) FILTER (WHERE coalesce(fim, '') <> btrim(coalesce(ano_conclusao, ''))
                          AND btrim(coalesce(ano_conclusao, '')) ~ '^\d{4}-\d{2}$') AS muda_termino,
       count(*) FILTER (WHERE coalesce(inicio, '') <> '' AND inicio = fim) AS hoje_inicio_igual_termino,
       count(*) FILTER (WHERE coalesce(fim, '') = '') AS hoje_sem_termino
FROM _div
GROUP BY tipo_curso
ORDER BY tipo_curso;

-- Lista para a coordenação conferir (ids e datas; nenhum dado pessoal)
SELECT orientacao_id, discente_id, tipo_curso, inicio AS inicio_atual, data_ingresso AS inicio_novo,
       fim AS termino_atual, ano_conclusao AS termino_novo
FROM _div
ORDER BY tipo_curso, discente_id;

-- B. Discente com mais de uma orientação principal ativa do mesmo curso (as duas seriam atualizadas)
SELECT 'B. discentes com orientação principal duplicada' AS etapa, discente_id, count(*) AS orientacoes
FROM _div
GROUP BY discente_id
HAVING count(*) > 1
ORDER BY discente_id;

-- C. Fora do alcance: o discente não tem a data, então a orientação NÃO muda (conferir à mão) -------
SELECT 'C. orientação com início e discente sem ingresso' AS etapa, count(*) AS total
FROM public.orientacoes o JOIN public.discentes d ON d.id = o.discente_id
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado') AND o.tipo = d.tipo_curso
  AND coalesce(o.cancelado, false) IS FALSE AND o.status <> 'cancelado'
  AND (o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id))
  AND btrim(coalesce(d.data_ingresso, '')) = '' AND btrim(coalesce(o.inicio, '')) <> ''
UNION ALL
SELECT 'C. orientação com término e discente sem conclusão', count(*)
FROM public.orientacoes o JOIN public.discentes d ON d.id = o.discente_id
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado') AND o.tipo = d.tipo_curso
  AND coalesce(o.cancelado, false) IS FALSE AND o.status <> 'cancelado'
  AND (o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id))
  AND btrim(coalesce(d.ano_conclusao, '')) = '' AND btrim(coalesce(o.fim, '')) <> '';

-- D. Aplicação (dentro da transação) ---------------------------------------------------------------
-- Backup das linhas antes de mudar. Fica na tabela do esquema public só se trocar para COMMIT;
-- RLS ligada e sem política: nenhum papel do app consegue ler.
CREATE TABLE IF NOT EXISTS public._bkp_h35_orientacoes AS
  SELECT now() AS salvo_em, o.* FROM public.orientacoes o WHERE false;
ALTER TABLE public._bkp_h35_orientacoes ENABLE ROW LEVEL SECURITY;
INSERT INTO public._bkp_h35_orientacoes
  SELECT now(), o.* FROM public.orientacoes o WHERE o.id IN (SELECT orientacao_id FROM _div);

CREATE TEMP TABLE _antes ON COMMIT DROP AS
SELECT (SELECT count(*) FROM public.egressos) AS egressos;

CREATE TEMP TABLE _resultado ON COMMIT DROP AS
SELECT public.propagar_datas_discente_orientacao(d.id, false) AS atualizadas
FROM public.discentes d
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado')
  AND d.id IN (SELECT discente_id FROM _div);

SELECT 'D. resultado' AS etapa,
       (SELECT coalesce(sum(atualizadas), 0) FROM _resultado) AS orientacoes_atualizadas,
       (SELECT count(*) FROM _div) AS esperado_na_previa,
       (SELECT count(*) FROM public.egressos) - (SELECT egressos FROM _antes) AS egressos_criados;

-- E. Conferência: não deve sobrar divergência ----------------------------------------------------
SELECT 'E. divergências restantes (esperado 0)' AS etapa, count(*) AS total
FROM public.orientacoes o
JOIN public.discentes d ON d.id = o.discente_id
WHERE d.tipo_curso IN ('Mestrado', 'Doutorado')
  AND o.tipo = d.tipo_curso
  AND coalesce(o.cancelado, false) IS FALSE
  AND o.status <> 'cancelado'
  AND (o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id))
  AND (
    (btrim(coalesce(d.data_ingresso, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
       AND coalesce(o.inicio, '') <> btrim(d.data_ingresso))
    OR (btrim(coalesce(d.ano_conclusao, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
       AND coalesce(o.fim, '') <> btrim(d.ano_conclusao))
  );

-- PRÉVIA: desfaz tudo. Trocar por COMMIT somente depois da conferência da coordenação.
ROLLBACK;
