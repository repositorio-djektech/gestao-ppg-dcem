-- H-35 (D-46): descarta as tabelas de backup criadas pelos scripts da cascata de datas.
-- SÓ DEPOIS de a coordenação conferir as orientações alinhadas e as duplicadas removidas (P-43).
-- Depois disso não há como desfazer o alinhamento nem recuperar as orientações removidas.
--
-- Roda em transação e termina em ROLLBACK (prévia). Troque a última linha por COMMIT para descartar.

BEGIN;

-- Prévia: o que existe e quantas linhas
SELECT '_bkp_h35_orientacoes' AS tabela, count(*) AS linhas FROM public._bkp_h35_orientacoes
UNION ALL
SELECT '_bkp_h35_orientacoes_duplicadas', count(*) FROM public._bkp_h35_orientacoes_duplicadas;

DROP TABLE IF EXISTS public._bkp_h35_orientacoes;
DROP TABLE IF EXISTS public._bkp_h35_orientacoes_duplicadas;

SELECT count(*) AS backups_restantes
  FROM information_schema.tables
 WHERE table_schema = 'public' AND table_name LIKE '\_bkp\_h35\_%';

ROLLBACK;
