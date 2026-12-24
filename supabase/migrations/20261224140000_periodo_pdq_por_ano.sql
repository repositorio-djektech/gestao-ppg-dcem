-- D-58 (H-45): período do PDQ editável por ano de avaliação.
--
-- Colunas opcionais na tabela da nota de corte (mesma RLS: só suporte e coordenador escrevem).
-- Em branco vale o padrão do código: a partir de 2026, os 3 anos anteriores e o ano da avaliação;
-- antes disso, os 4 anos anteriores. Os critérios I a III não usam estas colunas.
-- Aditiva: não altera nenhuma linha. Reversão: DROP COLUMN das duas colunas. Idempotente.

ALTER TABLE public.avaliacao_notas_corte
  ADD COLUMN IF NOT EXISTS pdq_ano_inicio integer,
  ADD COLUMN IF NOT EXISTS pdq_ano_fim integer;

ALTER TABLE public.avaliacao_notas_corte
  DROP CONSTRAINT IF EXISTS avaliacao_notas_corte_periodo_pdq_valido;
ALTER TABLE public.avaliacao_notas_corte
  ADD CONSTRAINT avaliacao_notas_corte_periodo_pdq_valido CHECK (
    (pdq_ano_inicio IS NULL AND pdq_ano_fim IS NULL)
    OR (
      pdq_ano_inicio IS NOT NULL AND pdq_ano_fim IS NOT NULL
      AND pdq_ano_inicio >= 1990 AND pdq_ano_fim <= 2100
      AND pdq_ano_inicio <= pdq_ano_fim
    )
  );
