-- D-46 (H-35), correção da migração 20261202120000.
--
-- A função public.propagar_datas_discente_orientacao() é SECURITY DEFINER e de uso interno (gatilho e
-- script de atualização). O `REVOKE ... FROM PUBLIC` da migração anterior não basta no Supabase: o
-- esquema public concede EXECUTE a anon e authenticated por privilégio padrão, então a função ficou
-- chamável por RPC (inclusive sem login). Aqui o EXECUTE é retirado de todos os papéis do app.
--
-- O gatilho continua funcionando: ele roda com o dono da função (SECURITY DEFINER) e não depende do
-- EXECUTE do papel que gravou o discente. O script de atualização roda como administrador do banco.

REVOKE ALL ON FUNCTION public.propagar_datas_discente_orientacao(bigint, boolean)
  FROM PUBLIC, anon, authenticated;

-- Função de gatilho: não é chamável como função comum, mas mantém o mesmo critério.
REVOKE ALL ON FUNCTION public.trg_discentes_cascata_datas_orientacao()
  FROM PUBLIC, anon, authenticated;
