-- H-43 (D-55): move os cadastros de Pós-Doutorado de DISCENTES para PESQUISADORES.
--
-- MEXE EM DADOS REAIS. Rodar só depois da migração 20261223140000_pesquisadores.sql e com a
-- confirmação da coordenação. Tudo numa transação; backups em _bkp_h43_*.
--
-- Regras (D-55):
--   * cada discente com tipo_curso = 'Pós-Doutorado' gera um pesquisador (supervisor = docente da
--     orientação de pós-doutorado; datas da orientação, e a ficha como reserva quando a ficha vai
--     embora);
--   * as orientações do tipo 'Pós-Doutorado' passam a ligar ao pesquisador (pesquisador_id) e
--     perdem o discente_id;
--   * se a ficha de discente não tem mais nada ligado (orientações, coautorias, IC, eventos,
--     patentes, produção, projetos, CPF), ela é APAGADA;
--   * se tem (ex.: orientação de Doutorado), a ficha FICHA em Discentes com o curso dessa orientação
--     (e as coautorias com ela), para a coordenação revisar. Nunca apaga o que tem vínculo.
-- Idempotente: sem discente 'Pós-Doutorado' não faz nada.

BEGIN;

CREATE TABLE IF NOT EXISTS public._bkp_h43_discentes AS
  SELECT * FROM public.discentes WHERE tipo_curso = 'Pós-Doutorado';
CREATE TABLE IF NOT EXISTS public._bkp_h43_orientacoes AS
  SELECT * FROM public.orientacoes
   WHERE tipo = 'Pós-Doutorado' OR discente_id IN (SELECT id FROM public._bkp_h43_discentes);
CREATE TABLE IF NOT EXISTS public._bkp_h43_coautores AS
  SELECT * FROM public.publicacoes_coautores_programa
   WHERE discente_id IN (SELECT id FROM public._bkp_h43_discentes);
ALTER TABLE public._bkp_h43_discentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_h43_orientacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_h43_coautores ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  d record;
  o record;
  v_id bigint;
  v_ing text;
  v_fim text;
  v_status text;
  v_doc bigint;
  v_restantes int;
  v_outros int;
  v_curso text;
  v_fica boolean;
  v_criados int := 0;
  v_apagados int := 0;
  v_ficaram int := 0;
BEGIN
  FOR d IN SELECT * FROM public.discentes WHERE tipo_curso = 'Pós-Doutorado' ORDER BY id LOOP
    SELECT * INTO o FROM public.orientacoes
     WHERE discente_id = d.id AND tipo = 'Pós-Doutorado' ORDER BY id LIMIT 1;

    SELECT count(*) INTO v_restantes FROM public.orientacoes
     WHERE discente_id = d.id AND tipo IS DISTINCT FROM 'Pós-Doutorado';
    SELECT
      (SELECT count(*) FROM public.iniciacao_cientifica WHERE discente_id = d.id)
      + (SELECT count(*) FROM public.eventos_discentes WHERE discente_id = d.id)
      + (SELECT count(*) FROM public.patentes_discentes WHERE discente_id = d.id)
      + (SELECT count(*) FROM public.producao_tecnica_discentes WHERE discente_id = d.id)
      + (SELECT count(*) FROM public.projetos_discentes WHERE discente_id = d.id)
      + (SELECT count(*) FROM public.discentes_dados_pessoais WHERE discente_id = d.id)
      INTO v_outros;

    -- A ficha fica quando tem orientação de outro tipo ou qualquer outro vínculo
    v_fica := v_restantes > 0 OR v_outros > 0;

    -- Datas: da orientação de pós-doutorado; ficha como reserva quando ela vai embora
    IF v_fica THEN
      v_ing := coalesce(o.inicio, '');
      v_fim := coalesce(o.fim, '');
    ELSE
      v_ing := coalesce(nullif(btrim(coalesce(d.data_ingresso, '')), ''), o.inicio, '');
      v_fim := coalesce(nullif(btrim(coalesce(d.ano_conclusao, '')), ''), o.fim, '');
    END IF;
    v_doc := coalesce(o.docente_id, d.docente_orientador_id);
    v_status := CASE
      WHEN coalesce(o.cancelado, false) OR (NOT v_fica AND d.status = 'desligado') THEN 'desligado'
      WHEN v_fim ~ '^\d{4}-(0[1-9]|1[0-2])$' AND to_date(v_fim || '-01', 'YYYY-MM-DD') <= current_date THEN 'concluido'
      ELSE 'em_andamento'
    END;

    INSERT INTO public.pesquisadores
      (nome, data_ingresso, ano_conclusao, status, docente_supervisor_id, supervisor,
       link_lattes, link_comprovacao, observacoes, created_at)
    VALUES
      (d.nome, v_ing, v_fim, v_status, v_doc,
       coalesce((SELECT nome FROM public.docentes WHERE id = v_doc), ''),
       d.link_lattes, d.link_comprovacao, d.observacoes, d.created_at)
    RETURNING id INTO v_id;
    v_criados := v_criados + 1;

    UPDATE public.orientacoes
       SET pesquisador_id = v_id, discente_id = NULL
     WHERE discente_id = d.id AND tipo = 'Pós-Doutorado';

    IF v_fica THEN
      -- Fica em Discentes com o curso da orientação que sobrou (as coautorias ficam com ela)
      SELECT tipo INTO v_curso FROM public.orientacoes
       WHERE discente_id = d.id AND tipo IN ('Doutorado', 'Mestrado') ORDER BY id LIMIT 1;
      UPDATE public.discentes SET tipo_curso = coalesce(v_curso, '') WHERE id = d.id;
      v_ficaram := v_ficaram + 1;
    ELSE
      -- Coautorias (se houver) acompanham o pesquisador antes de a ficha sair
      UPDATE public.publicacoes_coautores_programa
         SET pesquisador_id = v_id, discente_id = NULL, tipo = 'pesquisador'
       WHERE discente_id = d.id;
      DELETE FROM public.discentes WHERE id = d.id;
      v_apagados := v_apagados + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'H-43: % pesquisador(es) criado(s); % ficha(s) apagada(s); % ficha(s) mantida(s) em Discentes.',
    v_criados, v_apagados, v_ficaram;
END $$;

-- Conferência (deve dar 0 e 0)
SELECT
  (SELECT count(*) FROM public.discentes WHERE tipo_curso = 'Pós-Doutorado') AS posdoc_em_discentes,
  (SELECT count(*) FROM public.orientacoes WHERE tipo = 'Pós-Doutorado' AND pesquisador_id IS NULL) AS orientacoes_posdoc_sem_pesquisador,
  (SELECT count(*) FROM public.pesquisadores) AS pesquisadores;

COMMIT;
