-- H-35 (D-46): remove as 7 orientações de mestrado/doutorado duplicadas pelo import do Lattes.
--
-- Origem: o import identificava a orientação por docente + discente + tipo + ANO DO INÍCIO. A concluída
-- chega do Lattes sem início (usa o ano da conclusão), então não casava com a orientação já cadastrada
-- (início real) e criava outra, com início = término (valor provisório; P-33). O import foi corrigido
-- (casa por docente + discente + tipo e desempata pelo título), mas as duplicadas já gravadas ficam.
--
-- Roda ANTES do script 20261209_h35_datas_orientacoes_de_discentes.sql: aquele alinha as datas das
-- orientações ao discente, e com as duplicadas ainda no banco elas ficariam idênticas às originais.
--
-- PRÉVIA POR PADRÃO: tudo roda dentro de uma transação terminada em ROLLBACK (mostra os números reais e
-- não grava nada). Para aplicar, a coordenação confere a prévia e o desenvolvedor troca o ROLLBACK final
-- por COMMIT. NÃO rodar em produção sem a confirmação da coordenação (dados reais).
-- Não imprime nome nem CPF: só ids, curso e datas (AAAA-MM).
--
-- Só remove um id da lista abaixo se TODAS as verificações passarem (etapa B):
--   1. existe uma orientação "original" do mesmo docente, discente e tipo, de id menor, não cancelada;
--   2. a duplicada tem início = término (valor provisório do import) e a original não;
--   3. a duplicada não tem nada que a original não tenha (link, projeto, linha de pesquisa);
--   4. nenhuma Iniciação Científica aponta para a duplicada (o gatilho trg_orientacoes_sync_iniciacao_apagar
--      apaga a IC ligada à orientação que é excluída).
-- O que não passar fica de fora e aparece na prévia (aprovada = false).
BEGIN;

-- Ids conferidos pela coordenação (o maior id de cada par; 52 e 73 têm títulos quase iguais)
CREATE TEMP TABLE _lista (id bigint PRIMARY KEY) ON COMMIT DROP;
INSERT INTO _lista (id) VALUES (61), (62), (63), (64), (65), (66), (73);

-- A. Todos os grupos com mais de uma orientação ativa do mesmo docente + discente + tipo.
--    Só para conhecimento: mostra se existe algum grupo fora da lista (o script não mexe nele).
SELECT 'A. grupos com mais de uma orientação ativa' AS etapa, g.discente_id, g.tipo, g.ids,
       (SELECT bool_and(i IN (SELECT id FROM _lista)) FROM unnest(g.ids[2:]) AS i) AS duplicadas_na_lista
FROM (
  SELECT docente_id, discente_id, tipo, array_agg(id ORDER BY id) AS ids
  FROM public.orientacoes
  WHERE tipo IN ('Mestrado', 'Doutorado') AND coalesce(cancelado, false) IS FALSE AND status <> 'cancelado'
  GROUP BY docente_id, discente_id, tipo
  HAVING count(*) > 1
) g
ORDER BY g.discente_id;

-- B. Verificação de cada id da lista
CREATE TEMP TABLE _verif ON COMMIT DROP AS
SELECT d.id AS duplicada_id, orig.id AS original_id, d.discente_id, d.tipo,
       d.inicio AS dup_inicio, d.fim AS dup_fim, orig.inicio AS orig_inicio, orig.fim AS orig_fim,
       (orig.id IS NOT NULL) AS tem_original,
       (orig.id IS NOT NULL AND btrim(coalesce(d.inicio, '')) <> '' AND d.inicio = d.fim
          AND coalesce(orig.inicio, '') <> coalesce(orig.fim, '')) AS dup_provisoria,
       (orig.id IS NOT NULL
          AND (btrim(coalesce(d.link_comprovacao, '')) = '' OR d.link_comprovacao = orig.link_comprovacao)
          AND (d.projeto_id IS NULL OR d.projeto_id = orig.projeto_id)
          AND (d.linha_pesquisa_id IS NULL OR d.linha_pesquisa_id = orig.linha_pesquisa_id)) AS nada_a_mais,
       NOT EXISTS (SELECT 1 FROM public.iniciacao_cientifica ic WHERE ic.orientacao_id = d.id) AS sem_ic,
       (lower(btrim(regexp_replace(coalesce(d.titulo_trabalho, ''), '\s+', ' ', 'g')))
          = lower(btrim(regexp_replace(coalesce(orig.titulo_trabalho, ''), '\s+', ' ', 'g')))) AS mesmo_titulo
FROM _lista l
JOIN public.orientacoes d ON d.id = l.id
LEFT JOIN LATERAL (
  SELECT o.* FROM public.orientacoes o
  WHERE o.docente_id = d.docente_id AND o.discente_id = d.discente_id AND o.tipo = d.tipo
    AND o.id < d.id AND coalesce(o.cancelado, false) IS FALSE AND o.status <> 'cancelado'
  ORDER BY o.id LIMIT 1
) orig ON true;

-- C. Prévia: o que será removido e o que ficará de fora
SELECT 'C. prévia' AS etapa, v.*,
       (v.tem_original AND v.dup_provisoria AND v.nada_a_mais AND v.sem_ic) AS aprovada
FROM _verif v
ORDER BY v.discente_id, v.duplicada_id;

SELECT 'C. ids da lista que não existem mais' AS etapa, l.id
FROM _lista l WHERE NOT EXISTS (SELECT 1 FROM public.orientacoes o WHERE o.id = l.id);

-- D. Aplicação (dentro da transação)
-- Backup das linhas antes de apagar. Só fica gravado se trocar para COMMIT; RLS ligada e sem política:
-- nenhum papel do app consegue ler. Apagar a tabela depois que a coordenação conferir.
CREATE TABLE IF NOT EXISTS public._bkp_h35_orientacoes_duplicadas AS
  SELECT now() AS salvo_em, o.* FROM public.orientacoes o WHERE false;
ALTER TABLE public._bkp_h35_orientacoes_duplicadas ENABLE ROW LEVEL SECURITY;

CREATE TEMP TABLE _aprovadas ON COMMIT DROP AS
SELECT duplicada_id AS id, original_id, discente_id, tipo
FROM _verif WHERE tem_original AND dup_provisoria AND nada_a_mais AND sem_ic;

INSERT INTO public._bkp_h35_orientacoes_duplicadas
  SELECT now(), o.* FROM public.orientacoes o WHERE o.id IN (SELECT id FROM _aprovadas);

WITH apagadas AS (
  DELETE FROM public.orientacoes WHERE id IN (SELECT id FROM _aprovadas) RETURNING id
)
SELECT 'D. resultado' AS etapa,
       (SELECT count(*) FROM _lista) AS na_lista,
       (SELECT count(*) FROM _aprovadas) AS aprovadas,
       (SELECT count(*) FROM apagadas) AS apagadas;

-- E. Conferência: as originais continuam e cada aluno afetado ficou com uma só orientação ativa
SELECT 'E. originais ausentes (esperado 0)' AS etapa, count(*) AS total
FROM _aprovadas a WHERE NOT EXISTS (SELECT 1 FROM public.orientacoes o WHERE o.id = a.original_id)
UNION ALL
SELECT 'E. alunos afetados com mais de uma orientação ativa do mesmo tipo (esperado 0)', count(*)
FROM (
  SELECT a.discente_id, a.tipo FROM _aprovadas a
  JOIN public.orientacoes o ON o.discente_id = a.discente_id AND o.tipo = a.tipo
   AND coalesce(o.cancelado, false) IS FALSE AND o.status <> 'cancelado'
  GROUP BY a.discente_id, a.tipo HAVING count(DISTINCT o.id) > 1
) x;

-- PRÉVIA: desfaz tudo. Trocar por COMMIT somente depois da conferência da coordenação.
ROLLBACK;
