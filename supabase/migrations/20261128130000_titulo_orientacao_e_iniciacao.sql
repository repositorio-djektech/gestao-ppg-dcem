-- H-33 / D-44: o título do trabalho passa a ser o MESMO campo em Orientações e em Iniciações.
--
-- Relato do docente (27/11): o título da IC aparecia na tela Iniciações mas não no formulário
-- "Editar Orientação", e o título da dissertação/tese vinha vazio depois do import do Lattes.
-- Causas:
--   1. o import gravava o título só dentro do texto de `observacoes` ("Título: X | ..."), nunca na
--      coluna orientacoes.titulo_trabalho (criada na 20261122120000); o código foi corrigido junto
--      desta migração;
--   2. os gatilhos de sincronização (D-30/D-40) copiavam o título só de observacoes e só na criação:
--      Iniciações lia iniciacao_cientifica.titulo, Orientações lia orientacoes.titulo_trabalho, e
--      nenhum acompanhava o outro.
--
-- Aqui:
--   * orientacoes.titulo_trabalho <-> iniciacao_cientifica.titulo se espelham nos dois sentidos
--     (só muda o que MUDOU, como o resto da sincronização, e com a proteção contra laço);
--   * ao criar a iniciação a partir da orientação, o título vem de titulo_trabalho e, se vazio, do
--     texto de observacoes (compatível com o que já existe);
--   * backfill: orientações antigas com "Título: X" em observacoes passam a ter titulo_trabalho, e os
--     dois lados da IC se completam. Nada é apagado nem sobrescrito: só campos vazios são preenchidos.
--
-- Reversão: restaurar as funções da 20261122130000 (trg_orientacoes_sync_iniciacao,
-- ic_criar_orientacao_espelho, trg_iniciacao_sync_orientacao_atualizar).

-- 1. Orientações -> Iniciações ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_orientacoes_sync_iniciacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cod text;
  v_ic public.iniciacao_cientifica%ROWTYPE;
  v_tipo text;
  v_disc bigint;
  v_doc bigint;
  v_ano int;
  v_inicio text;
  v_fim text;
  v_titulo text;
BEGIN
  -- Gatilho disparado por outro gatilho (a sincronização do outro lado): não faz nada
  IF pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;

  v_cod := public.ic_codigo_de_tipo_orientacao(NEW.tipo);

  IF TG_OP = 'UPDATE' THEN
    SELECT * INTO v_ic FROM public.iniciacao_cientifica WHERE orientacao_id = NEW.id;
    IF FOUND THEN
      -- Deixou de ser iniciação: some do outro lado
      IF v_cod IS NULL THEN
        DELETE FROM public.iniciacao_cientifica WHERE id = v_ic.id;
        RETURN NULL;
      END IF;

      v_tipo := CASE WHEN NEW.tipo IS DISTINCT FROM OLD.tipo THEN v_cod ELSE v_ic.tipo END;
      v_disc := CASE WHEN NEW.discente_id IS DISTINCT FROM OLD.discente_id THEN NEW.discente_id ELSE v_ic.discente_id END;
      v_doc := CASE WHEN NEW.docente_id IS DISTINCT FROM OLD.docente_id THEN NEW.docente_id ELSE v_ic.docente_orientador_id END;
      v_inicio := CASE WHEN NEW.inicio IS DISTINCT FROM OLD.inicio THEN coalesce(NEW.inicio, '') ELSE v_ic.inicio END;
      v_fim := CASE WHEN NEW.fim IS DISTINCT FROM OLD.fim THEN coalesce(NEW.fim, '') ELSE v_ic.fim END;
      -- Título: acompanha só quando o título da orientação mudou (e não é esvaziado)
      v_titulo := coalesce(v_ic.titulo, '');
      IF NEW.titulo_trabalho IS DISTINCT FROM OLD.titulo_trabalho
         AND nullif(btrim(coalesce(NEW.titulo_trabalho, '')), '') IS NOT NULL THEN
        v_titulo := btrim(NEW.titulo_trabalho);
      END IF;
      v_ano := v_ic.ano;
      IF public.ic_ano_de_texto(NEW.inicio) IS DISTINCT FROM public.ic_ano_de_texto(OLD.inicio)
         AND public.ic_ano_de_texto(NEW.inicio) IS NOT NULL THEN
        v_ano := public.ic_ano_de_texto(NEW.inicio);
      END IF;

      IF (v_tipo, v_disc, v_doc, v_ano, v_inicio, v_fim, v_titulo) IS DISTINCT FROM
         (v_ic.tipo, v_ic.discente_id, v_ic.docente_orientador_id, v_ic.ano, v_ic.inicio, v_ic.fim, coalesce(v_ic.titulo, '')) THEN
        UPDATE public.iniciacao_cientifica
           SET tipo = v_tipo,
               discente_id = v_disc,
               docente_orientador_id = v_doc,
               ano = v_ano,
               inicio = v_inicio,
               fim = v_fim,
               titulo = v_titulo,
               updated_at = now()
         WHERE id = v_ic.id;
      END IF;
      RETURN NULL;
    END IF;
  END IF;

  -- INSERT, ou UPDATE de uma orientação que virou iniciação e ainda não tem espelho
  IF v_cod IS NOT NULL THEN
    INSERT INTO public.iniciacao_cientifica
      (discente_id, tipo, ano, docente_orientador_id, titulo, observacoes, bolsa_cnpq, orientacao_id, inicio, fim)
    VALUES (
      NEW.discente_id,
      v_cod,
      coalesce(public.ic_ano_de_texto(NEW.inicio), public.ic_ano_de_texto(NEW.fim)),
      NEW.docente_id,
      coalesce(nullif(btrim(coalesce(NEW.titulo_trabalho, '')), ''), public.ic_titulo_de_observacoes(NEW.observacoes)),
      public.ic_fomento_de_observacoes(NEW.observacoes),
      '',
      NEW.id,
      coalesce(NEW.inicio, ''),
      coalesce(NEW.fim, '')
    );
  END IF;
  RETURN NULL;
END;
$$;

-- 2. Iniciações -> Orientações ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ic_criar_orientacao_espelho(p public.iniciacao_cientifica)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id bigint;
BEGIN
  INSERT INTO public.orientacoes
    (tipo, inicio, fim, status, cancelado, docente_id, discente_id, link_comprovacao, observacoes,
     flag_orientador_principal, titulo_trabalho)
  VALUES (
    public.ic_tipo_orientacao_de_codigo(p.tipo),
    CASE
      WHEN nullif(btrim(coalesce(p.inicio, '')), '') IS NOT NULL THEN btrim(p.inicio)
      WHEN p.ano IS NULL THEN ''
      ELSE p.ano::text || '-02'
    END,
    CASE
      WHEN nullif(btrim(coalesce(p.fim, '')), '') IS NOT NULL THEN btrim(p.fim)
      WHEN p.ano IS NULL THEN ''
      ELSE p.ano::text || '-12'
    END,
    'em_andamento',
    false,
    p.docente_orientador_id,
    p.discente_id,
    '',
    concat_ws(' | ',
      CASE WHEN coalesce(p.titulo, '') <> '' THEN 'Título: ' || p.titulo END,
      nullif(p.observacoes, ''),
      CASE WHEN p.discente_id IS NULL AND coalesce(p.discente_nome, '') <> ''
           THEN 'Discente (não cadastrado): ' || p.discente_nome END
    ),
    false,
    coalesce(p.titulo, '')
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_iniciacao_sync_orientacao_atualizar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_o public.orientacoes%ROWTYPE;
  v_tipo text;
  v_disc bigint;
  v_doc bigint;
  v_inicio text;
  v_fim text;
  v_titulo text;
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;

  IF NEW.orientacao_id IS NOT NULL THEN
    SELECT * INTO v_o FROM public.orientacoes WHERE id = NEW.orientacao_id;
  END IF;

  -- Sem espelho (registro antigo, ou o espelho foi apagado): cria e vincula
  IF NEW.orientacao_id IS NULL OR NOT FOUND THEN
    UPDATE public.iniciacao_cientifica
       SET orientacao_id = public.ic_criar_orientacao_espelho(NEW)
     WHERE id = NEW.id;
    RETURN NULL;
  END IF;

  v_tipo := CASE WHEN NEW.tipo IS DISTINCT FROM OLD.tipo THEN public.ic_tipo_orientacao_de_codigo(NEW.tipo) ELSE v_o.tipo END;
  v_disc := CASE WHEN NEW.discente_id IS DISTINCT FROM OLD.discente_id THEN NEW.discente_id ELSE v_o.discente_id END;
  v_doc := CASE WHEN NEW.docente_orientador_id IS DISTINCT FROM OLD.docente_orientador_id THEN NEW.docente_orientador_id ELSE v_o.docente_id END;
  v_inicio := v_o.inicio;
  v_fim := v_o.fim;
  -- Título: acompanha só quando o título da iniciação mudou (e não é esvaziado)
  v_titulo := coalesce(v_o.titulo_trabalho, '');
  IF NEW.titulo IS DISTINCT FROM OLD.titulo
     AND nullif(btrim(coalesce(NEW.titulo, '')), '') IS NOT NULL THEN
    v_titulo := btrim(NEW.titulo);
  END IF;
  -- Mudou o ano: ajusta início e término só se o ano da orientação for outro (preserva os meses)
  IF NEW.ano IS NOT NULL AND NEW.ano IS DISTINCT FROM OLD.ano THEN
    IF public.ic_ano_de_texto(v_o.inicio) IS DISTINCT FROM NEW.ano THEN
      v_inicio := NEW.ano::text || '-02';
    END IF;
    IF public.ic_ano_de_texto(v_o.fim) IS DISTINCT FROM NEW.ano THEN
      v_fim := NEW.ano::text || '-12';
    END IF;
  END IF;
  -- Mudou o início ou o término em Iniciações: a orientação acompanha. O início só muda se vier
  -- preenchido; o término pode ser esvaziado (orientação em andamento).
  IF NEW.inicio IS DISTINCT FROM OLD.inicio AND nullif(btrim(coalesce(NEW.inicio, '')), '') IS NOT NULL THEN
    v_inicio := btrim(NEW.inicio);
  END IF;
  IF NEW.fim IS DISTINCT FROM OLD.fim THEN
    v_fim := btrim(coalesce(NEW.fim, ''));
  END IF;

  IF (v_tipo, v_disc, v_doc, v_inicio, v_fim, v_titulo) IS DISTINCT FROM
     (v_o.tipo, v_o.discente_id, v_o.docente_id, v_o.inicio, v_o.fim, coalesce(v_o.titulo_trabalho, '')) THEN
    UPDATE public.orientacoes
       SET tipo = v_tipo,
           discente_id = v_disc,
           docente_id = v_doc,
           inicio = v_inicio,
           fim = v_fim,
           titulo_trabalho = v_titulo
     WHERE id = v_o.id;
  END IF;
  RETURN NULL;
END;
$$;

-- 3. Backfill: só preenche campos vazios ------------------------------------------------------------
-- 3a. Orientações (qualquer tipo): "Título: X" do texto de observacoes vira titulo_trabalho.
UPDATE public.orientacoes
   SET titulo_trabalho = public.ic_titulo_de_observacoes(observacoes)
 WHERE coalesce(btrim(titulo_trabalho), '') = ''
   AND observacoes LIKE 'Título: %'
   AND public.ic_titulo_de_observacoes(observacoes) <> '';

-- 3b. IC já espelhadas: completa o lado que estiver vazio com o do outro.
UPDATE public.orientacoes o
   SET titulo_trabalho = i.titulo
  FROM public.iniciacao_cientifica i
 WHERE i.orientacao_id = o.id
   AND coalesce(btrim(o.titulo_trabalho), '') = ''
   AND coalesce(btrim(i.titulo), '') <> '';

UPDATE public.iniciacao_cientifica i
   SET titulo = o.titulo_trabalho
  FROM public.orientacoes o
 WHERE i.orientacao_id = o.id
   AND coalesce(btrim(i.titulo), '') = ''
   AND coalesce(btrim(o.titulo_trabalho), '') <> '';
