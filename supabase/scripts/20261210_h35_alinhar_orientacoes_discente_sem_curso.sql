-- H-35 (D-46) / P-43(b): alinha ao cadastro do discente as orientações de mestrado/doutorado cujo
-- discente está SEM curso cadastrado (`tipo_curso` em branco). O script 20261209_h35_datas_orientacoes_de_discentes.sql
-- só alcançou discentes com curso preenchido; estes ficaram de fora (migração 20261209120000 liberou a
-- cascata para eles nas próximas edições, mas o que já está gravado precisa deste script).
--
-- ANTES DE APLICAR: a coordenação confere a lista da etapa A. O script assume que a data do cadastro
-- do discente é a correta (D-46: o discente manda). Nos casos conhecidos a orientação diz 2025-02 e o
-- discente diz 2026-02. Se a data real for a da orientação, NÃO aplique: corrija o discente em Discentes
-- (a cascata atualiza a orientação) e rode de novo a prévia.
--
-- PRÉVIA POR PADRÃO: tudo roda em transação terminada em ROLLBACK (nada é gravado). Para aplicar,
-- troque o ROLLBACK final por COMMIT.
-- Não imprime nome nem CPF: só ids e datas (AAAA-MM).
--
-- Alcance (o mesmo da função public.propagar_datas_discente_orientacao):
--   - discente sem `tipo_curso`, com UM curso (Mestrado ou Doutorado) entre as orientações não canceladas;
--   - orientação principal (flag ou orientador do discente) e não cancelada;
--   - NÃO entram (etapa B): discente com mais de uma orientação principal do mesmo curso (ex.: duplicata
--     à espera da decisão da P-43a) ou com mestrado e doutorado juntos.
-- O término NÃO é tocado quando o discente não tem conclusão (p_limpar_fim = false): o término previsto
-- já digitado não se perde. Como só o início muda, status e egressos não se alteram (etapa D confere).
BEGIN;

-- Orientações principais, ativas, de mestrado/doutorado, de discente sem curso
CREATE TEMP TABLE _cand ON COMMIT DROP AS
SELECT o.id AS orientacao_id, d.id AS discente_id, o.tipo, o.inicio, d.data_ingresso, o.fim,
       d.ano_conclusao,
       (SELECT count(DISTINCT x.tipo) FROM public.orientacoes x
         WHERE x.discente_id = d.id AND x.tipo IN ('Mestrado', 'Doutorado')
           AND coalesce(x.cancelado, false) IS FALSE AND x.status <> 'cancelado') AS cursos,
       (SELECT count(*) FROM public.orientacoes x
         WHERE x.discente_id = d.id AND x.tipo = o.tipo
           AND coalesce(x.cancelado, false) IS FALSE AND x.status <> 'cancelado'
           AND (x.flag_orientador_principal IS TRUE
                OR (d.docente_orientador_id IS NOT NULL AND x.docente_id = d.docente_orientador_id))) AS principais
FROM public.orientacoes o
JOIN public.discentes d ON d.id = o.discente_id
WHERE btrim(coalesce(d.tipo_curso, '')) = ''
  AND o.tipo IN ('Mestrado', 'Doutorado')
  AND coalesce(o.cancelado, false) IS FALSE
  AND o.status <> 'cancelado'
  AND (o.flag_orientador_principal IS TRUE
       OR (d.docente_orientador_id IS NOT NULL AND o.docente_id = d.docente_orientador_id));

-- Divergentes: início ou término (se o discente tem conclusão válida) diferentes do discente
CREATE TEMP TABLE _div ON COMMIT DROP AS
SELECT * FROM _cand c
WHERE (btrim(coalesce(c.data_ingresso, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
         AND coalesce(c.inicio, '') <> btrim(c.data_ingresso))
   OR (btrim(coalesce(c.ano_conclusao, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
         AND coalesce(c.fim, '') <> btrim(c.ano_conclusao));

-- A. O que será alterado --------------------------------------------------------------------------
SELECT 'A. serão alteradas' AS etapa, orientacao_id, discente_id, tipo,
       inicio AS inicio_atual, data_ingresso AS inicio_novo,
       fim AS termino_atual, ano_conclusao AS conclusao_do_discente
FROM _div
WHERE cursos = 1 AND principais = 1
ORDER BY discente_id, orientacao_id;

-- B. Divergentes que NÃO serão alteradas (decisão da coordenação) ----------------------------------
SELECT 'B. ficam de fora' AS etapa, orientacao_id, discente_id, tipo, inicio AS inicio_atual,
       data_ingresso AS inicio_do_discente,
       CASE WHEN cursos > 1 THEN 'discente com mestrado e doutorado'
            ELSE 'mais de uma orientação principal do mesmo curso' END AS motivo
FROM _div
WHERE NOT (cursos = 1 AND principais = 1)
ORDER BY discente_id, orientacao_id;

-- C. Contagem ---------------------------------------------------------------------------------------
SELECT 'C. contagem' AS etapa,
       (SELECT count(*) FROM _div WHERE cursos = 1 AND principais = 1) AS serao_alteradas,
       (SELECT count(*) FROM _div WHERE NOT (cursos = 1 AND principais = 1)) AS ficam_de_fora,
       (SELECT count(*) FROM _div WHERE cursos = 1 AND principais = 1
          AND coalesce(fim, '') <> btrim(coalesce(ano_conclusao, ''))
          AND btrim(coalesce(ano_conclusao, '')) ~ '^\d{4}-\d{2}$') AS mudam_termino;

-- D. Aplicação (dentro da transação) ---------------------------------------------------------------
-- Backup das linhas antes de mudar (RLS ligada e sem política: nenhum papel do app lê).
CREATE TABLE IF NOT EXISTS public._bkp_h35_orientacoes_sem_curso AS
  SELECT now() AS salvo_em, o.* FROM public.orientacoes o WHERE false;
ALTER TABLE public._bkp_h35_orientacoes_sem_curso ENABLE ROW LEVEL SECURITY;
INSERT INTO public._bkp_h35_orientacoes_sem_curso
  SELECT now(), o.* FROM public.orientacoes o
  WHERE o.id IN (SELECT orientacao_id FROM _div WHERE cursos = 1 AND principais = 1);

CREATE TEMP TABLE _antes ON COMMIT DROP AS
SELECT (SELECT count(*) FROM public.egressos) AS egressos,
       (SELECT count(*) FROM public.orientacoes WHERE status = 'concluido') AS concluidas,
       (SELECT count(*) FROM public.orientacoes WHERE status = 'em_andamento') AS em_andamento;

CREATE TEMP TABLE _resultado ON COMMIT DROP AS
SELECT public.propagar_datas_discente_orientacao(discente_id, false) AS atualizadas
FROM (SELECT DISTINCT discente_id FROM _div WHERE cursos = 1 AND principais = 1) q;

SELECT 'D. resultado' AS etapa,
       (SELECT coalesce(sum(atualizadas), 0) FROM _resultado) AS orientacoes_atualizadas,
       (SELECT count(*) FROM _div WHERE cursos = 1 AND principais = 1) AS esperado_na_previa,
       (SELECT count(*) FROM public.egressos) - (SELECT egressos FROM _antes) AS egressos_criados,
       (SELECT count(*) FROM public.orientacoes WHERE status = 'concluido') - (SELECT concluidas FROM _antes) AS concluidas_a_mais,
       (SELECT count(*) FROM public.orientacoes WHERE status = 'em_andamento') - (SELECT em_andamento FROM _antes) AS em_andamento_a_mais;

-- E. Conferência: das orientações que entraram, não deve sobrar divergência ---------------------------
SELECT 'E. divergências restantes entre as alteradas (esperado 0)' AS etapa, count(*) AS total
FROM public.orientacoes o
JOIN public.discentes d ON d.id = o.discente_id
WHERE o.id IN (SELECT orientacao_id FROM _div WHERE cursos = 1 AND principais = 1)
  AND ((btrim(coalesce(d.data_ingresso, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
          AND coalesce(o.inicio, '') <> btrim(d.data_ingresso))
    OR (btrim(coalesce(d.ano_conclusao, '')) ~ '^\d{4}-(0[1-9]|1[0-2])$'
          AND coalesce(o.fim, '') <> btrim(d.ano_conclusao)));

-- PRÉVIA: desfaz tudo. Trocar por COMMIT somente depois da conferência da coordenação.
ROLLBACK;
