# Modelo de Dados SQL e Schema do Supabase — Gestão PPG DCEM

Este documento detalha o modelo relacional completo implementado no PostgreSQL via Supabase para o sistema **Gestão PPG DCEM**, cobrindo todas as 27 tabelas ativas, seus campos, tipos, chaves primárias e estrangeiras, índices de performance e políticas RLS (Row Level Security).

---

## 1. Visão Geral do Schema e Relacionamentos

```
                        ┌────────────────────────┐
                        │      auth.users        │
                        └───────────┬────────────┘
                                    │ 1:1
                                    ▼
                        ┌────────────────────────┐
                        │        profiles        │
                        └───────────┬────────────┘
                                    │ N:1 (opcional)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                               docentes                                 │
│  (id PK, nome, id_lattes, scopus_id, openalex_id, orc_id, categoria,   │
│   bolsa_cnpq, jdp, jdp_desde, ano_doutorado, status, cpf, siape...)   │
└───────┬──────────────┬──────────────┬──────────────┬──────────────┬────┘
        │              │              │              │              │
        │ N:N          │ 1:N          │ 1:N          │ N:N          │ 1:N
        ▼              ▼              ▼              ▼              ▼
┌──────────────┐┌──────────────┐┌──────────────┐┌──────────────┐┌──────────────┐
│  docentes_   ││  discentes   ││  egressos    ││ disciplinas_ ││  projetos_   │
│   linhas     ││(orientador_id││(orientador_id││   docentes   ││   pesquisa   │
└───────┬──────┘└──────┬───────┘└──────┬───────┘└──────┬───────┘└──────┬───────┘
        │              │               │               │               │
        ▼              ▼               ▼               ▼               │
┌──────────────┐┌──────────────┐┌──────────────┐┌──────────────┐       │
│   linhas_    ││ orientacoes  ││  publicacoes_││ disciplinas  │       │
│   pesquisa   ││ (docente_id, ││   coautores_ ││  (docente_id,│       │
└──────────────┘│  discente_id)││   programa   ││   codigo...) │       │
                └──────────────┘└──────┬───────┘└──────────────┘       │
                                       │                               │
                                       ▼                               │
                        ┌────────────────────────┐                     │
                        │      publicacoes       │                     │
                        │(id PK, titulo, autores,│                     │
                        │ estrato_qualis, doi...)│                     │
                        └───────────▲────────────┘                     │
                                    │ N:N                              │
                        ┌───────────┴────────────┐                     │
                        │  publicacoes_docentes  │                     │
                        └────────────────────────┘                     │
                                                                       │
        ┌──────────────────────────────────────────────────────────────┘
        │
        ├─► projetos_participantes (N:N com docentes)
        ├─► projetos_discentes (N:N com discentes)
        └─► iniciacao_cientifica (N:1 com discentes, projetos e docentes)
```

---

## 2. Dicionário de Tabelas do Banco de Dados

### 2.1 Pessoas e Estrutura Institucional

#### `docentes`

Armazena o corpo docente vinculado ao programa (Permanentes, Colaboradores, Visitantes).

- `id`: `bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `nome`: `text NOT NULL`
- `scopus_id`: `text DEFAULT ''` — ID numérico no Scopus/Elsevier
- `indice_h`: `integer DEFAULT 0` — Índice-h informado
- `bolsa_cnpq`: `text DEFAULT ''` — Nível de bolsa de produtividade (ex: '1A', '1B', '2', 'Não possui')
- `jdp`: `boolean DEFAULT false` — Flag de Jovem Docente Permanente
- `jdp_desde`: `integer` — Ano de entrada como JDP (limite CAPES de 4 anos)
- `ano_doutorado`: `integer` — Ano de obtenção do doutorado (limite CAPES de 10 anos para JDP)
- `programas_permanente`: `integer NOT NULL DEFAULT 1` (≥ 1) — Número de programas em que o docente é permanente, incluindo o PPG-DCEM. A produção sem coautoria de discente ou egresso é dividida por esse número em DPI, DPT e DPI2 (Ficha CAPES, item 2.4.1). Migration `20261102120000_docentes_programas_permanente.sql`
- `categoria`: `text` — `'permanente'`, `'colaborador'`, `'visitante'`, `'jdp'`
- `id_lattes`: `text` — Identificador estável de 16 dígitos do CNPq (possui índice único `idx_docentes_id_lattes_unique`)
- `openalex_id`: `text` — Identificador OpenAlex (índice único `idx_docentes_openalex_id_unique`)
- `orc_id`: `text` — Código ORCID
- `cpf`: `text DEFAULT '' UNIQUE` — CPF (apenas dígitos)
- `siape`: `text DEFAULT ''` — Matrícula SIAPE na UFS
- `email`: `text DEFAULT ''` — E-mail de contato
- `licenca`: `text DEFAULT ''` — Períodos de licença
- `status`: `boolean DEFAULT true` — Docente ativo ou inativo
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `discentes`

Registra os discentes de mestrado e doutorado do programa (e os alunos de IC, `Graduação`). **Pós-Doutorado não é discente (D-55):** o gatilho `trg_discentes_sem_posdoc` recusa `tipo_curso` pós-doutorado; esses cadastros ficam em `pesquisadores`.

- `id`: `bigint PRIMARY KEY`
- `nome`: `text NOT NULL`
- `cpf`: `text DEFAULT ''`
- `data_ingresso`: `text DEFAULT ''` — mês e ano de ingresso, gravado `AAAA-MM` (D-29). **Fonte do início da orientação de mestrado/doutorado (D-46):** alterar propaga para `orientacoes.inicio`
- `ano_conclusao`: `text DEFAULT ''` — **conclusão em mês e ano (fonte única, D-29)**, gravada `AAAA-MM`. **Também fonte do término da orientação (D-46):** alterar propaga para `orientacoes.fim`
- `data_conclusao`: `date` (opcional) — **sem uso desde a D-28** (zerada ao salvar; lida só como legado). Migração `20261105120000`, aplicada em 04/11
- `status`: `text DEFAULT 'em_andamento'` — `'em_andamento'`, `'titulado'`, `'desligado'` (D-26, ajustada pela D-28). Em andamento/titulado vêm da conclusão em **mês e ano** (sem conclusão ou mês futuro = em andamento; a partir do mês = titulado); desligado é manual. Valores antigos `ativo` e `concluido` são mapeados pela migração.
- `tipo_curso`: `text DEFAULT ''` — `'Mestrado'` ou `'Doutorado'`
- `link_lattes`: `text DEFAULT ''`
- `orientador`: `text DEFAULT ''` — Nome textual legado
- `docente_orientador_id`: `bigint REFERENCES docentes(id)` — Vínculo relacional com docente
- `projeto_id`: `bigint REFERENCES projetos_pesquisa(id)`
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `egressos`

Acompanhamento dos profissionais titulados pelo programa.

- `id`: `bigint PRIMARY KEY`
- `nome`: `text NOT NULL`
- `ano_titulacao`: `integer`
- `ano_ingresso`: `text`
- `tipo_curso`: `text` — `'Mestrado'` ou `'Doutorado'`
- `atuacao_profissional`: `text DEFAULT ''`
- `atuacao_setor`: `text NOT NULL DEFAULT ''` — `'ensino_superior'`, `'instituicao_pesquisa'`, `'industria_servicos'`, `'outro'`, `'nao_atua_na_area'` ou `''` (não informado); indicadores 2.3.1 a 2.3.3
- `atuacao_pais`: `text NOT NULL DEFAULT ''` — `'brasil'`, `'exterior'` ou `''`
- `destaque`: `boolean NOT NULL DEFAULT false` e `destaque_justificativa`: `text NOT NULL DEFAULT ''` — destaques do item 2.3.4 (até 5 por faixa: 2020–2024, 2015–2019, 2010–2014). Migration `20261102130000_patentes_discente_egresso_e_egressos_atuacao.sql`
- `lattes_id`: `text`
- `link_lattes`: `text DEFAULT ''`
- `orientador`: `text DEFAULT ''`
- `docente_orientador_id`: `bigint REFERENCES docentes(id)`
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `ppg`

Dados institucionais do programa.

- `id`: `bigint PRIMARY KEY`
- `nome`: `text NOT NULL` (PPG-DCEM)
- `modalidade`: `text DEFAULT 'Acadêmico'`
- `nivel`: `text DEFAULT 'Mestrado/Doutorado'`
- `uf`: `text DEFAULT 'SE'` (ou default 'SP' no legado)
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `patentes_docentes` e `producao_tecnica_docentes`

Vínculo registro ↔ docente (autoria), no molde de `publicacoes_docentes`. Migração `20261105130000`, aplicada em 04/11.

- `id`: `bigint` (identity), `patente_id` ou `producao_tecnica_id`: `bigint` (FK com `ON DELETE CASCADE`), `docente_id`: `bigint` (FK com `ON DELETE CASCADE`), `created_at`.
- `UNIQUE (patente_id, docente_id)` / `UNIQUE (producao_tecnica_id, docente_id)`.
- RLS: leitura para autenticados; INSERT/DELETE da coordenação ou do docente sobre a própria linha.

#### `patentes_discentes`, `producao_tecnica_discentes` e `eventos_discentes`

Discentes ligados a patentes, produção técnica e eventos (P-35, D-41). Migração `20261123120000`.

- `id`, `patente_id` | `producao_tecnica_id` | `evento_id` (FK `ON DELETE CASCADE`), `discente_id` (FK `ON DELETE CASCADE`), `created_at`; `UNIQUE` por par registro/discente.
- RLS: leitura para autenticados; escrita da coordenação (`is_admin_staff()`) e, em patentes e produção técnica, do docente vinculado ao registro por `patentes_docentes`/`producao_tecnica_docentes`. Eventos: só a coordenação.

Na mesma migração: `publicacoes.docente_atribuido_id` (FK para `docentes`, `ON DELETE SET NULL`; docente que recebe a publicação quando há mais de um autor, art. 8º §7º) e `docentes.ingresso_ufs` (texto AAAA-MM, critério de desempate).

#### `ppg_textos`

Textos curtos do programa por chave (H-10). Hoje só o item 1.3 da ficha (políticas afirmativas). Migração `20261104130000` aplicada em 04/11.

- `chave`: `text PRIMARY KEY` (`item_1_3_politicas_afirmativas`)
- `texto`: `text NOT NULL DEFAULT ''` (limite de 4000 caracteres validado na aplicação)
- `updated_at`: `timestamp with time zone DEFAULT now()`
- RLS: leitura para autenticados; INSERT e UPDATE só `suporte` e `coordenador`; sem DELETE.

#### `profiles`

Tabela de perfis que estende `auth.users` do Supabase.

- `id`: `bigint PRIMARY KEY`
- `user_id`: `uuid UNIQUE REFERENCES auth.users(id)`
- `email`: `text NOT NULL`
- `name`: `text DEFAULT ''`
- `role`: `text DEFAULT 'capes'` — Valores oficiais: `'suporte'`, `'coordenador'`, `'auxiliar'`, `'docente'`, `'capes'`
- `docente_id`: `bigint UNIQUE REFERENCES docentes(id)` — Vincula o login ao registro do docente
- `created_at`: `timestamp with time zone DEFAULT now()`

---

### 2.2 Formação e Ensino

#### `pesquisadores`

Pesquisadores em pós-doutorado (D-55, H-43, migração `20261223140000`). **Sem CPF nem outros dados pessoais.** Página `/pesquisadores`, grupo Pessoas.

- `id`: `bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
- `nome`: `text NOT NULL`
- `data_ingresso`: `text DEFAULT ''` — `AAAA-MM`
- `ano_conclusao`: `text DEFAULT ''` — `AAAA-MM`; fonte do status, como em discentes (D-29)
- `status`: `text` — `'em_andamento'`, `'concluido'`, `'desligado'` (efetivo calculado na leitura)
- `docente_supervisor_id`: `bigint REFERENCES docentes(id) ON DELETE SET NULL` e `supervisor`: `text` — mesmo formato do orientador de discentes (D-11)
- `link_lattes`, `link_comprovacao`, `observacoes`, `created_at`
- RLS: leitura a autenticados; INSERT/UPDATE para equipe ou docente com `docente_supervisor_id` nulo/próprio; DELETE só equipe. Coautoria em publicação usa `publicacoes_coautores_programa.pesquisador_id` (tipo `'pesquisador'`), escolhida no seletor de coautoria de Publicações; **não conta** no NP, ATD nem DPTDE1 (só orientando e egresso contam) e "sem coautoria" não a apaga.

#### `orientacoes`

Orientações de mestrado, doutorado, pós-doutorado, IC e TCC.

- `id`: `bigint PRIMARY KEY`
- `docente_id`: `bigint REFERENCES docentes(id)`
- `discente_id`: `bigint REFERENCES discentes(id)` — nulo no pós-doutorado
- `pesquisador_id`: `bigint REFERENCES pesquisadores(id) ON DELETE SET NULL` — só no tipo Pós-Doutorado (D-55); `CHECK orientacoes_discente_ou_pesquisador` impede os dois ao mesmo tempo. O papel é **Supervisor** e a flag `flag_orientador_principal` fica `true`. Fica fora de ORI, ATD, SO, PSA e DP4A
- `tipo`: `text DEFAULT ''` — Nível (`'Mestrado'`, `'Doutorado'`, etc.)
- `inicio`: `text DEFAULT ''` — mês e ano, gravado `AAAA-MM` (D-29)
- `fim`: `text DEFAULT ''` — mês e ano de término, `AAAA-MM`; vazio = em andamento (D-29)
- `status`: `text DEFAULT 'ativo'` — `'ativo'`, `'concluido'`, `'cancelado'`, `'em_andamento'`
- `data_defesa`: `date` — Data exata da defesa
- `flag_orientador_principal`: `boolean DEFAULT false` — Diferencia orientador principal de coorientador
- `cancelado`: `boolean DEFAULT false`
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`
- **Nota arquitetural:** Possui função trigger `trg_orientacoes_derivar_status()` para manter sincronizado o status efetivo da orientação.
- **Datas vêm do discente (D-46, migração `20261202120000`):** o gatilho `trg_discentes_cascata_datas_orientacao` (em `discentes`, `AFTER UPDATE OF data_ingresso, ano_conclusao`, só quando o valor muda) chama `propagar_datas_discente_orientacao(discente_id, limpar_fim)` (SECURITY DEFINER, uso interno): `data_ingresso` → `inicio` e `ano_conclusao` → `fim` da orientação **principal, não cancelada, de Mestrado/Doutorado do mesmo curso** do discente. Coorientações, canceladas (orientador anterior, D-23), Graduação/IC/IT/IE e Pós-Doutorado não mudam. Ingresso vazio ou inválido não apaga o início; conclusão vazia limpa o término (valor inválido não propaga). O status (`trg_orientacoes_derivar_status`) e o egresso (D-35) seguem pelos gatilhos de `orientacoes`. Atualização das orientações já gravadas: `supabase/scripts/20261209_h35_datas_orientacoes_de_discentes.sql` (prévia com ROLLBACK; aplicar só após conferência). A regra de lacuna `orientacao_datas_divergentes_do_discente` aponta as divergências que escaparem (edição direta em Orientações).

#### `disciplinas`

Disciplinas ofertadas na pós-graduação e graduação.

- `id`: `bigint PRIMARY KEY`
- `nome`: `text NOT NULL`
- `codigo`: `text DEFAULT ''`
- `creditos`: `integer DEFAULT 0`
- `ano_semestre`: `text DEFAULT ''` (ex: '2025/1')
- `nivel`: `text` — `'pos_graduacao'` ou `'graduacao'`
- `docente_id`: `bigint REFERENCES docentes(id)` — Docente responsável principal legado
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`
- **Decisão do Cliente:** Esta tabela **NÃO é preenchida pela Importação Lattes**. O preenchimento é manual pelo programa.

#### `disciplinas_docentes`

Tabela N:N que permite múltiplos docentes vinculados a uma mesma disciplina.

- `id`: `bigint PRIMARY KEY`
- `disciplina_id`: `bigint REFERENCES disciplinas(id) ON DELETE CASCADE`
- `docente_id`: `bigint REFERENCES docentes(id) ON DELETE CASCADE`
- `created_at`: `timestamp with time zone DEFAULT now()`
- Constraint única: `uq_disciplinas_docentes (disciplina_id, docente_id)`

---

### 2.3 Pesquisa, Produção e Fomento

#### `publicacoes`

Produção bibliográfica (artigos em periódicos, trabalhos em anais, capítulos de livros).

- `id`: `bigint PRIMARY KEY`
- `titulo`: `text NOT NULL`
- `autores`: `text NOT NULL`
- `periodico`: `text NOT NULL`
- `ano`: `integer NOT NULL`
- `doi`: `text DEFAULT ''`
- `fator_impacto_jcr`: `numeric` — Fator de impacto JCR do periódico
- `estrato_qualis`: `text` — Código textual do Qualis (`'A1'`, `'A2'`, `'A3'`, `'A4'`, `'B1'`, `'B2'`, `'B3'`, `'B4'`, `'C'`)
- `tipo_producao`: `text` — `'Artigo em periódico'`, `'Trabalho em anais'`, `'Capítulo'`
- `indicacao_nivel`: `integer` — Destaque de nível (2 ou 3) para relatório CAPES
- `justificativa_indicacao`: `text`
- `qualis_origem`: `text` — `'manual'` ou `'sugerido_confirmado'`
- `qualis_sugestao_justificativa`: `text` — Justificativa da sugestão baseada em métricas
- `justificativa`: `text DEFAULT ''`
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `publicacoes_docentes`

Tabela N:N que relaciona publicações a múltiplos docentes do programa.

- `id`: `bigint PRIMARY KEY`
- `publicacao_id`: `bigint REFERENCES publicacoes(id) ON DELETE CASCADE`
- `docente_id`: `bigint REFERENCES docentes(id) ON DELETE CASCADE`
- `created_at`: `timestamp with time zone DEFAULT now()`
- Constraint única: `uq_publicacoes_docentes (publicacao_id, docente_id)`

#### `publicacoes_coautores_programa`

Rastreamento e confirmação de coautorias com alunos e egressos para o cálculo do índice PDQ e indicadores CAPES.

- `id`: `bigint PRIMARY KEY`
- `publicacao_id`: `bigint REFERENCES publicacoes(id) ON DELETE CASCADE`
- `discente_id`: `bigint REFERENCES discentes(id)`
- `egresso_id`: `bigint REFERENCES egressos(id)`
- `tipo`: `text DEFAULT 'orientando'` — `'orientando'`, `'egresso'`, `'sem_coautoria'`
- `nome_citado`: `text DEFAULT ''`
- `grau_confianca`: `numeric DEFAULT 1.0`
- `confirmado_por`: `text`
- `confirmado_em`: `timestamp with time zone DEFAULT now()`
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `qualis`

Catálogo oficial de referência dos estratos Qualis da CAPES.

- `id`: `bigint PRIMARY KEY`
- `estrato`: `text NOT NULL` (`'A1'`, `'A2'`, etc. com índice `idx_qualis_estrato`)
- `nome`: `text DEFAULT ''`
- `descricao`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`
- `updated_at`: `timestamp with time zone DEFAULT now()`
- **Regra de Propagação:** A edição ou exclusão de um estrato no catálogo é sincronizada e propagada para a coluna `publicacoes.estrato_qualis` através do serviço `src/services/qualis.ts`.

#### `projetos_pesquisa`

Projetos de pesquisa coordenados ou executados pelo corpo do programa.

- `id`: `bigint PRIMARY KEY`
- `titulo`: `text NOT NULL`
- `descricao`: `text DEFAULT ''`
- `inicio`: `text DEFAULT ''` — mês e ano, gravado `AAAA-MM` (D-29)
- `fim`: `text DEFAULT ''` — mês e ano, `AAAA-MM` (texto "Atual" do Lattes é mantido)
- `coordenador_id`: `bigint REFERENCES docentes(id)`
- `financiamento`: `boolean DEFAULT false`
- `orgao_fomento`: `text DEFAULT ''`
- `financiador_nome`: `text`
- `valor_financiamento`: `numeric`
- `classificacao`: `text` — `'institucional'` ou `'individual'`
- `comprovante_url`: `text` — URL do PDF anexado no Supabase Storage
- `link_comprovacao`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`

#### `projetos_participantes`

Membros docentes participantes da equipe de um projeto.

- `projeto_id`: `bigint REFERENCES projetos_pesquisa(id) ON DELETE CASCADE`
- `docente_id`: `bigint REFERENCES docentes(id) ON DELETE CASCADE`
- `papel`: `text` (ex.: 'Pesquisador', 'Colaborador')
- `created_at`: `timestamp with time zone DEFAULT now()`
- Chave primária composta: `(projeto_id, docente_id)`

#### `projetos_discentes`

Discentes vinculados à equipe do projeto de pesquisa.

- `projeto_id`: `bigint REFERENCES projetos_pesquisa(id) ON DELETE CASCADE`
- `discente_id`: `bigint REFERENCES discentes(id) ON DELETE CASCADE`
- `papel`: `text DEFAULT 'participante'`
- `created_at`: `timestamp with time zone DEFAULT timezone('utc'::text, now())`
- Chave primária composta: `(projeto_id, discente_id)`

#### `iniciacao_cientifica`

Bolsistas e voluntários de IC, IT e Iniciação em Extensão.

- `id`: `bigint PRIMARY KEY`
- `discente_id`: `bigint REFERENCES discentes(id)`
- `discente_nome`: `text`
- `tipo`: `text` — `'iniciacao_cientifica'`, `'iniciacao_tecnologica'`, `'iniciacao_extensao'`
- `orientacao_id`: `bigint REFERENCES orientacoes(id) ON DELETE SET NULL`, único — orientação espelhada (sincronização por gatilhos, D-30; migração `20261119130000`)
- `ano`: `integer`
- `docente_orientador_id`: `bigint REFERENCES docentes(id)`
- `projeto_id`: `bigint REFERENCES projetos_pesquisa(id)`
- `titulo`: `text DEFAULT ''`
- `bolsa_cnpq`: `text DEFAULT ''`
- `observacoes`: `text DEFAULT ''`
- `created_at`: `timestamp with time zone DEFAULT now()`
- `updated_at`: `timestamp with time zone DEFAULT now()`

#### `linhas_pesquisa` e `docentes_linhas`

- `linhas_pesquisa`: `id`, `nome`, `area`, `created_at`
- `docentes_linhas`: Chave N:N (`id PK`, `docente_id FK`, `linha_id FK`, `created_at`), com constraint única `uq_docentes_linhas`.
- `projetos_linhas` (D-50, H-39, migração `20261223120000`): N:N projeto–linha (`id PK`, `projeto_id FK`, `linha_id FK`, `created_at`), constraint única `uq_projetos_linhas`, `ON DELETE CASCADE` nos dois lados. RLS: leitura para autenticados; INSERT/DELETE da gestão (`is_admin_staff`) e do docente que coordena o projeto; sem UPDATE. `projetos_pesquisa.linha_pesquisa_id` é **legado** (copiado para a tabela nova, não é mais gravado pela tela). Os demais registros (publicações, patentes, orientações, iniciação, eventos, impacto social e produção técnica) seguem com uma linha em `linha_pesquisa_id`.

---

### 2.4 Demais Produções e Extensão

- **`patentes`:** `id`, `titulo`, `status` ('Concessão', 'Licenciamento', 'Pendente'), `autores`, `inpi`, `ambito` ('nacional', 'internacional'), `ano_deposito` (inteiro opcional, 1900–2100: ano de depósito ou concessão usado em DPPn/DPPi; sem ele os indicadores usam o ano de cadastro `created_at` como aproximação legada), `com_discente_egresso` (boolean, padrão `false`: patente com autoria de discente ou egresso, usada no DPPDE) e `discentes_egressos` (texto com nomes e vínculo, como evidência), `tipo` ('PI', 'MU', etc.), `link_comprovacao`, `observacoes`.
- **`producao_tecnica`:** `id`, `titulo`, `ano`, `autores`, `tipo` ('Software', 'Relatório', 'Patente'), `link_comprovacao`, `observacoes`.
- **`premiacoes`:** `id`, `titulo`, `ano`, `nome_premiado`, `instituicao`, `link_comprovacao`, `observacoes`.
- **`eventos`:** `id`, `docente`, `evento`, `local_data`, `papel`, `tipo` ('Trabalho completo', 'Resumo'), `nacionalidade` ('Nacional', 'Internacional'), `link_comprovacao`, `observacoes`.
- **`mobilidade_docente`:** `id`, `tipo` ('docente', 'discente', 'visitante'), `nome`, `instituicao`, `periodo`, `link`, `modalidade` ('nacional', 'internacional'), `link_comprovacao`, `observacoes`.
- **`impacto_social`:** `id`, `titulo`, `descricao`, `ano`, `link_comprovacao`, `observacoes`.
- **`impactos_vinculos`:** Vínculo N:N entre um impacto social e entidades do sistema (`id PK`, `impacto_social_id FK`, `entidade` text, `entidade_id` bigint), constraint única `uq_impactos_vinculos_impacto_entidade`.

---

### 2.5 Auditoria e Integrações

- **`logs`:** Histórico de auditoria de alterações do sistema (`id`, `user_id FK`, `user_email`, `user_nome`, `acao`, `entidade`, `entidade_id`, `detalhes jsonb`, `created_at`).
- **`scopus_val_log`:** Log técnico das validações de chamadas Scopus (`id`, `stage`, `data jsonb`, `created_at`).
- **Egressos por curso (D-35, migração `20261121120000`):** a função `sincronizar_egressos_orientacoes(p_orientacao_id)` (SECURITY DEFINER, idempotente) cria o egresso de cada orientação de Mestrado ou Doutorado concluída (mês do término atingido, orientador principal, não cancelada), um por nome + curso; cadastro antigo sem curso evita duplicar. O gatilho `trg_orientacoes_sincroniza_egresso` a chama quando a orientação é criada ou muda término, tipo, principal, cancelamento ou discente (falha vira aviso, nunca bloqueia a gravação). A tela Egressos também a chama ao abrir, para quem concluiu só pela passagem do mês. Só cria; nunca altera nem apaga. Aplicada em produção em 21/11/2026.
- **Campos e vínculos do Bloco 3 (H-31, migração `20261122120000`):** `disciplinas.ementa` e `referencias`; `linhas_pesquisa.descricao`; `publicacoes.fator_impacto_tipo` (`JCR`/`FWCI`/`OUTRO`), `fator_impacto_valor` e `fator_impacto_outro` (o `fator_impacto_jcr` antigo continua e só vale com o tipo JCR); `eventos.nacionalidade` aceita também `Regional` e `Local`, mais `financiadores`, `valor_total`, `comprovante_url`; `mobilidade_docente.modalidade` aceita `regional`; `premiacoes.abrangencia`, `tipo_premio` (`recursos_pesquisa`/`bolsa`/`mencao_honrosa`/`outro`) e `comprovante_url`; `impacto_social.item_ficha` (itens do quesito 3: `3.1`, `3.2_economico`, `3.2_social`, `3.2_cultural`, `3.3.1`, `3.3.2`, `3.3.3`), `abrangencia` e `comprovante_url`; `orientacoes.titulo_trabalho` (dissertação ou tese). Vínculos opcionais `projeto_id` e/ou `linha_pesquisa_id` (FK, `ON DELETE SET NULL`) em publicações, eventos, impacto social, produção técnica, patentes e orientações (`projeto_id`/`linha_pesquisa_id`), em premiações (`projeto_id`), em projetos e em iniciações (`linha_pesquisa_id`). Comprovantes em PDF vão para o bucket privado `comprovantes-projetos`, em uma pasta por módulo. Aplicada em produção em 21/11/2026.
- **Datas da iniciação (D-40, migração `20261122130000`):** `iniciacao_cientifica.inicio` e `fim` (texto `AAAA-MM`, padrão vazio), espelhados com `orientacoes.inicio`/`fim` pelos gatilhos da D-30 (só o que mudou é propagado; `ano` segue o ano do início; término em branco ao criar vale dezembro do ano do início). O gatilho `trg_iniciacao_normaliza_datas` mantém o `ano`. Aplicada em produção em 22/11/2026.
- **Cargo (D-39, migração `20261122140000`):** `profiles.cargo` (`NULL` ou `coordenador_adjunto`; só vale com o papel coordenador). Função `definir_cargo(alvo, cargo)` (SECURITY DEFINER, só suporte e coordenador) e gatilho `trg_profiles_cargo` (ninguém altera o cargo por UPDATE direto; mudar o papel limpa o cargo). Aplicada em produção em 22/11/2026.

- **Docente avaliador (D-54, migração `20261223130000`):** `profiles.avaliador boolean NOT NULL DEFAULT false`; só vale com o papel docente (o gatilho `trg_profiles_avaliador` limpa a marca se o papel muda). Só a função `definir_avaliador(alvo, valor)` (SECURITY DEFINER, só suporte e coordenador) altera a marca; o UPDATE direto pela API é recusado (42501). `get_user_role()` devolve `capes` ao docente avaliador quando o login dos docentes está fechado (D-47), e `hook_bloqueia_login_docentes` não o barra: ele entra e só lê. Reversão no cabeçalho da migração.
- **`avaliacao_notas_corte` (D-36, migração `20261121130000`):** nota de corte do PDQ por ano da avaliação do docente: `ano_avaliacao` (PK), `nota_corte` (numérico ≥ 0, padrão 1,0), `observacao`, `updated_at`. Leitura para autenticados; escrita só `suporte` e `coordenador`. Ano sem linha usa 1,0. Semente: 2026 = 1,0. Aplicada em produção em 21/11/2026.
- **`periodos_avaliacao`:** Períodos de avaliação CAPES cadastrados pela coordenação (D-32): `id`, `nome`, `ano_inicio`, `ano_fim` (de 1 a 10 anos), `ativo` (índice único parcial: **um só ativo**), `ano_referencia` (opcional), `created_at`, `updated_at`. Leitura para todos; escrita só `suporte` e `coordenador`; apagar só período inativo. A função `ativar_periodo_avaliacao(bigint)` troca o ativo de forma atômica. Semente: "Quadriênio 2025–2028", ativo.
- **`ppg_configuracoes`:** Configuração geral do PPG, linha única (`id = 1`): `lattes_ano_inicio` (padrão 2020) e `lattes_ano_fim` (opcional; vazio = fim do período ativo ou ano atual). Também guarda o fechamento anual do login dos docentes (D-47): `docentes_liberados_ate` (`timestamptz`, padrão 31/12/2026 23:59:59-03; fechado quando `now()` o alcança), `docentes_liberados_por` (uuid de quem liberou) e `docentes_liberados_em`. Funções: `login_docentes_status()`, `liberar_login_docentes()`, `docentes_login_fechado()` (interna) e `hook_bloqueia_login_docentes(jsonb)` (Auth Hook).
- **`sugestoes_vinculos_rejeitadas`:** Guarda histórico de sugestões automáticas rejeitadas manualmente pelo usuário para não re-sugerir o mesmo casamento (`id`, `tipo_vinculo`, `origem_identificador`, `alvo_identificador`, `motivo`, `rejeitado_por`, `created_at`).

---

## 3. Decisões Estruturais e Histórico de Decisões do Cliente

1. **A tabela `bancas` foi DROPada por decisão do cliente (v0.0.164):**
   - A gestão de bancas examinadoras foi descontinuada do escopo do sistema. A tabela foi removida do PostgreSQL, assim como suas rotas, abas no diálogo do docente, regras de lacunas e persistência no Lattes. **Não recriar a tabela `bancas`.**
2. **Disciplinas NÃO são gravadas pela Importação Lattes:**
   - O XML do Lattes contém dados de atividades de docência dispersos e heterogêneos. O cliente decidiu que as disciplinas da pós-graduação e seus vínculos devem ser cadastrados e mantidos manualmente na tela dedicada `/disciplinas`.
3. **Preservação de Dados Reais:**
   - Todos os docentes, discentes e produções cadastrados manualmente no banco representam dados acadêmicos reais do PPG-DCEM. Operações de sincronização e importação operam exclusivamente em modo de acréscimo e atualização por dedupe (`dedupe.ts`), sendo expressamente vedado truncar ou excluir registros sob alegação de "dados de teste".

---

## 4. Funções e Políticas RLS (Row Level Security)

### 4.1 Funções no Banco de Dados

- `get_user_role() RETURNS text`: Retorna o papel (`role`) do usuário atual a partir da tabela `profiles`.
- `is_admin_staff() RETURNS boolean`: Retorna `true` se o usuário logado pertencer ao staff administrativo (`suporte`, `coordenador` ou `auxiliar`).
- `get_user_docente_id() RETURNS bigint`: Retorna o `docente_id` associado ao perfil do usuário atual.
- `alterar_papel(uuid, text) RETURNS profiles`: Função com permissões `SECURITY DEFINER` para alterar papéis de usuários de forma auditada.
- `trg_orientacoes_derivar_status()`: Trigger que deriva o status de orientações com base na data de defesa ou término.

### 4.2 Políticas de Segurança RLS

Todas as tabelas do schema público possuem RLS ativado. O padrão de segurança estabelecido:

- **SELECT:** `SELECT` é concedido a todos os usuários autenticados (`profiles_select_all_authenticated`, `docentes_select_all`, `publicacoes_select_all`, etc.). Isso é necessário porque o sistema calcula métricas agregadas do programa para relatórios da CAPES.
- **INSERT / UPDATE:**
  - Usuários Staff (`suporte`, `coordenador`, `auxiliar`) possuem permissão de inserção e atualização em todas as tabelas.
  - Usuários com papel `docente` só possuem permissão de inserção e atualização em registros onde há vínculo direto com seu `docente_id` (ex.: suas próprias publicações via `publicacoes_docentes`, seus projetos coordenados, orientações onde é orientador e seus discentes).
- **DELETE:**
  - Restrito estritamente a administradores (`suporte` e `coordenador`). O papel `auxiliar` não possui permissão de exclusão (política `_delete_staff`).
  - Docentes têm direito de exclusão apenas em produções e orientações estritamente suas, sendo impedidos de excluir registros institucionais (docentes, discentes, egressos, eventos, patentes).
