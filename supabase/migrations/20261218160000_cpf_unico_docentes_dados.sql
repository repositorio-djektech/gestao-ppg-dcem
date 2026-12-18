-- D-49 fase 2, passo 2 (H-38): mantém a unicidade do CPF do docente na tabela nova.
--
-- A restrição docentes_cpf_key vale só para a coluna antiga, que o front deixa de gravar. Sem este
-- índice, dois docentes poderiam receber o mesmo CPF e o login por CPF (resolver-cpf) ficaria
-- ambíguo. CPF vazio é null, então não conta. Aplicar ANTES de publicar o front do passo 2.
-- Idempotente. Em produção os 15 CPFs atuais têm 11 dígitos e nenhum se repete.

CREATE UNIQUE INDEX IF NOT EXISTS docentes_dados_pessoais_cpf_key
  ON public.docentes_dados_pessoais (cpf)
  WHERE cpf IS NOT NULL;
