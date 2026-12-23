# Segurança, Perfis e Controle de Acesso — Gestão PPG DCEM

Este documento detalha o modelo de segurança, os cinco papéis oficiais de usuário, a matriz de permissões do sistema, a implementação de Row Level Security (RLS) no PostgreSQL e a gestão de credenciais seguras.

---

## 1. Hierarquia dos 5 Papéis Oficiais

O sistema adota um modelo de controle de acesso baseado em papéis (Role-Based Access Control — RBAC) formalizado em `src/types/database.ts` e `src/hooks/use-auth.tsx`:

```typescript
export type Role = 'suporte' | 'coordenador' | 'auxiliar' | 'docente' | 'capes'
```

| Papel             |          Nível           | Descrição e Atribuições Principais                                                                                                                                                                                                                       |
| :---------------- | :----------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`suporte`**     | Administrador do Sistema | Acesso técnico irrestrito. Criação, edição e exclusão de qualquer registro, acesso total à tela `/usuarios` e configuração do sistema.                                                                                                                   |
| **`coordenador`** |    Coordenação do PPG    | Gestão executiva do programa. Permissões globais de criação, edição e exclusão de dados acadêmicos, gestão de usuários (`/usuarios`, inclusive criar contas, D-53; excluir usuário segue só do suporte), relatórios e avaliações.                                                                                           |
| **`auxiliar`**    | Secretaria / Assistente  | Gestão operacional do programa. Pode criar e editar qualquer registro acadêmico, importar currículos e auditar lacunas. **Não possui permissão de exclusão** de registros nem acesso à gestão de usuários.                                               |
| **`docente`**     |   Docente do Programa    | Professor vinculado. Visualiza dados globais para acompanhar indicadores do programa; pode cadastrar e editar **estritamente seus próprios registros** (onde seu `docente_id` estiver vinculado), como orientações, disciplinas, publicações e projetos. |
| **`capes`**       |  Avaliador / Visitante   | Perfil estritamente de consulta (somente leitura). Visualiza relatórios, painel de lacunas, recondução e indicadores CAPES sem permissão de modificação de dados.                                                                                        |

> **Normalização de Papéis Legados:** Para preservar compatibilidade com registros de transição, a função `normalizarPapel()` em `src/hooks/use-auth.tsx` converte automaticamente valores legados: `'admin'` → `'suporte'`, `'editor'` → `'auxiliar'`, `'viewer'` → `'capes'`.

---

## 2. Matriz de Permissões no Frontend (`src/services/permissoes.ts`)

A lógica de autorização no cliente é centralizada em funções puras e auditadas que governam a exibição de botões e o bloqueio de ações na interface:

### 2.1 Permissão de Criação (`podeCriarNaTabela`)

- **`suporte`, `coordenador`, `auxiliar`:** Podem criar novos registros em todas as tabelas.
- **`capes`:** Não pode criar registros em nenhuma tabela.
- **`docente`:**
  - Pode criar em tabelas onde a produção acadêmica pode ser atrelada ao seu `docente_id`: `discentes`, `pesquisadores`, `egressos`, `orientacoes`, `disciplinas`, `projetos_pesquisa`, `publicacoes`, `iniciacao_cientifica`.
  - **Bloqueado** para tabelas institucionais e cadastros globais: `docentes`, `eventos`, `impacto_social`, `linhas_pesquisa`, `mobilidade_docente`, `patentes`, `premiacoes`, `producao_tecnica`, `ppg`, `usuarios`, `qualis`.

### 2.2 Permissão de Edição (`podeEditarRegistro`)

- **`suporte`, `coordenador`, `auxiliar`:** Podem editar qualquer registro.
- **`capes`:** Não pode editar nenhum registro.
- **`docente`:** Apenas registros nos quais há comprovação de vínculo com ele:
  - `docentes`: Apenas o seu próprio registro (`registro.id === docenteId`).
  - `pesquisadores` (D-55): onde é o `docente_supervisor_id`; sem supervisor, o docente pode assumir ao editar. Nunca exclui.
  - `discentes` e `egressos`: Onde é o `docente_orientador_id`. Para discente **sem orientador**, o docente se define orientador pela ação "Assumir orientação" (ver 2.4) e só então edita.
  - `orientacoes`: Onde é o `docente_id`.
  - `disciplinas`: Onde é o `docente_id` ou integrante da equipe docente.
  - `iniciacao_cientifica`: Onde é o `docente_orientador_id`.
  - `projetos_pesquisa`: Onde é o coordenador (`coordenador_id`) ou participante registrado em `projetos_participantes`.
  - `publicacoes`: Onde seu `docente_id` está associado via `publicacoes_docentes`.
  - Demais tabelas: Bloqueado.

### 2.3 Permissão de Exclusão (`podeExcluirRegistro`)

- **`suporte`, `coordenador`:** Podem excluir qualquer registro.
- **`auxiliar`:** **Nunca pode excluir registros** em nenhuma tabela (decisão expressa de segurança do produto).
- **`capes`:** Nunca pode excluir.
- **`docente`:**
  - Pode excluir apenas produções e orientações estritamente suas (`orientacoes`, `disciplinas`, `iniciacao_cientifica`, `projetos_pesquisa` onde é coordenador, `publicacoes` com vínculo).
  - **Nunca pode excluir pessoas ou entidades institucionais** (`docentes`, `discentes`, `egressos`).

### 2.4 Vínculo docente–discente (D-11; H-01, H-02, H-03)

| Situação do discente | Docente | Coordenação (suporte, coordenador, auxiliar) |
| :-- | :-- | :-- |
| Sem orientador | **Assume a orientação** (`podeAssumirOrientacao`) e passa a editar o discente. | Define o orientador pela edição do discente (F-03). |
| Com outro orientador | Pode se registrar como **coorientador** pela tela Orientações, campo Papel (D-52, que supera a D-25 nesse ponto). Coorientador vê o discente mas não o edita (D-24). | Altera o orientador principal pela edição do discente e registra coorientadores pela tela Orientações. |
| Com ele como orientador | Edita o discente. Não troca o orientador principal. | Idem. |

- Código: `src/services/permissoes.ts`, `src/services/vinculos-orientacao.ts`, `src/lib/discentes/orientador-form.ts`, `src/components/discentes/AcoesVinculoOrientacao.tsx`.
- RLS (`discentes_update`, migração `20261104120000`, aplicada em 04/11): o docente atualiza linhas dele **ou sem orientador**, e após o UPDATE o orientador tem de ser ele. Assim só consegue se definir orientador; não passa o discente a outro docente nem limpa o orientador.
- - RLS de INSERT (`discentes_insert`, migração `20261104140000`, aplicada em 04/11): o docente insere discente com orientador nulo ou ele mesmo (necessário ao import Lattes feito por docente).
- Assumir a orientação também cria a orientação principal em `orientacoes` (D-20). O auxiliar pode alterar o orientador principal (D-21).
- Na troca do orientador principal pela coordenação, a orientação em andamento do anterior é encerrada como cancelada e o novo ganha a principal (D-23). Coorientador não edita o discente (D-24).
- Em aberto: P-16 (RLS de `orientacoes` aceita flag principal vinda de docente). Os bloqueios do campo Papel (D-52) são de **interface e do serviço no navegador**: a RLS não os impõe, então quem gravar direto na API ainda consegue marcar a flag. Fechar no banco (gatilho) fica junto do P-16.

### 2.5 Visão restrita do docente (D-25; H-11 a H-14)

Suporte, coordenador e auxiliar não mudam. O papel **docente** vê:

| Tela | O que o docente vê |
| :-- | :-- |
| Lacunas | Só os números dele em todos os cards (`lib/lacunas/escopo-docente.ts`; relatório calculado no navegador). |
| Credenciamento | Os 5 cards gerais e só a própria linha (`lib/reconducao/escopo-docente.ts`), inclusive na impressão. |
| Docentes | CPF e SIAPE só do próprio registro, na tabela, no modal e na busca (`podeVerDadosPessoaisDocente`). "Editar Identificação" só no próprio (`podeEditarRegistro`). |
| Discentes | Os que orienta, os que coorienta e os sem orientador (`lib/discentes/visibilidade.ts`). |
| Orientações | Só as próprias e coorientações (`lib/orientacoes/exibicao.ts`). |
| Linhas de Pesquisa | Sem a coluna Ações. |
| Projetos de Pesquisa | Os que coordena e aqueles em que participa; edita e apaga só como coordenador (`lib/projetos/visibilidade.ts`). |
| Publicações | Só as vinculadas a ele (`lib/publicacoes/visibilidade.ts`); ao salvar fica sempre vinculado. |
| Patentes e Produção Técnica | Só as vinculadas a ele, por `patentes_docentes` e `producao_tecnica_docentes` (`lib/registros/visibilidade.ts`, `hooks/use-autoria-docente.tsx`). Discentes vinculados seguem a mesma regra; em Eventos, só a coordenação vincula. |
| Impressão `/imprimir/*` | Mesma visão restrita (`lib/impressao/escopo-docente.ts`). |

**RLS de escrita (migração `20261105130000`, aplicada em 04/11):** em patentes e produção técnica o docente insere, e edita/apaga só o que está vinculado a ele; o docente vincula só a si mesmo (a coordenação vincula os demais); `projetos_pesquisa_update` aceita coordenação ou o coordenador do projeto (participante não edita).
> **Limite importante (P-20):** é restrição de interface. A RLS de leitura segue `USING (true)`; quem consultar a API ainda lê esses dados. Proteção real exige restringir `SELECT` no banco.

### 2.6 Texto do item 1.3 (H-10)

Tabela `ppg_textos`: leitura para todo usuário autenticado; escrita só `suporte` e `coordenador` (`podeEditarTextoItem13` e RLS na migração `20261104130000`, aplicada em 04/11).

---

## 3. Row Level Security (RLS) no PostgreSQL

A segurança não depende apenas do frontend; todas as 27 tabelas do schema público do Supabase possuem políticas RLS ativas:

```sql
-- Exemplo de política de atualização para a tabela docentes:
CREATE POLICY docentes_update_staff_or_owner ON public.docentes
  FOR UPDATE
  TO authenticated
  USING (
    is_admin_staff() OR id = get_user_docente_id()
  );

-- Exemplo de política restritiva de exclusão:
CREATE POLICY docentes_delete_staff ON public.docentes
  FOR DELETE
  TO authenticated
  USING (
    get_user_role() IN ('suporte', 'coordenador')
  );
```

### 3.1 Funções Auxiliares de Segurança no Banco

- `get_user_role()`: Recupera o papel do usuário autenticado a partir de `public.profiles`. Com o login dos docentes fechado (D-47), devolve `docente_bloqueado` no lugar de `docente`: nenhuma policy casa com esse valor, então um token ainda vivo perde o acesso restrito do docente na hora.
- `is_admin_staff()`: Retorna `true` se o usuário for `suporte`, `coordenador` ou `auxiliar`.
- `get_user_docente_id()`: Retorna o ID numérico do docente vinculado ao `auth.uid()` corrente.
- `alterar_papel(user_uuid, novo_papel)`: Função `SECURITY DEFINER` executada exclusivamente por usuários `suporte` ou `coordenador` para alterar o papel de contas de terceiros com validação de enum. Suporte e coordenador atribuem qualquer um dos 5 papéis a qualquer usuário, menos a si mesmos (D-45).

---

## 4. Auditoria e Logs do Sistema (`public.logs`)

Toda operação relevante de criação, edição ou exclusão disparada pelos componentes CRUD e serviços registra um evento na tabela pública `logs` via `src/services/logs.ts`:

- Dados capturados: `user_id`, `user_email`, `user_nome`, `acao` ('criar', 'editar', 'excluir'), `entidade` (tabela afetada), `entidade_id`, `detalhes` (JSON estruturado com nome/título e justificativa), e `created_at`.
- Políticas RLS: Usuários autenticados podem inserir logs e ler o histórico geral de auditoria; modificações ou deleções de registros de log são restritas ao papel `suporte`.

---

## 5. Armazenamento Seguro de Segredos e Variáveis

| Categoria                     | Onde Reside                           | Como é Acessado                       | Exemplo                                       |
| :---------------------------- | :------------------------------------ | :------------------------------------ | :-------------------------------------------- |
| **Público / Cliente**         | Variáveis Vite (`VITE_*`)             | `import.meta.env.VITE_*`              | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| **Segredos Privados de API**  | Supabase Edge Functions Secrets Vault | `Deno.env.get('NOME')`                | `SCOPUS_API_KEY`                              |
| **Credencial Administrativa** | Supabase Auth Service Role            | Automático em Edge Functions internas | `SUPABASE_SERVICE_ROLE_KEY`                   |

### Coordenador adjunto e nomes dos papéis (D-39)

O **coordenador adjunto** tem o papel `coordenador` (as mesmas permissões) e o cargo `coordenador_adjunto`, que só rotula. Suporte e coordenador marcam o cargo na tela Usuários (botão "Tornar adjunto"). Nomes usados na tela: `suporte` = Suporte técnico; `coordenador` = Coordenador (ou Coordenador adjunto); `auxiliar` = Apoio ao preenchimento (secretaria); `docente` = Docente; `capes` = Avaliador (rótulo único em toda a tela, 23/12/2026; o papel interno continua `capes`, somente leitura).

O **docente avaliador** (D-54, H-42) mantém o papel `docente`; a marca `profiles.avaliador`, ligada por suporte e coordenador no interruptor "Avaliador" da tela Usuários, dá a **vista ampla somente leitura**: some a visão restrita de D-25/D-27 (registros, indicadores, lacunas e recondução de todos os docentes) e a Edge Function `relatorio-lacunas` o atende como atende a coordenação. A **escrita** continua a do docente (só os próprios registros) e os **dados pessoais** (CPF, e-mail, SIAPE de outros docentes; CPF de discentes) seguem restritos. Não vê Usuários, Configurações, Pedidos de senha nem Logs. Com o login dos docentes fechado (D-47) ele entra, mas vale como `capes` (só lê), no banco (`get_user_role`) e na interface (`papelEfetivo`). A restrição de leitura segue de interface (P-20); o banco continua aberto a autenticados.

### Autenticação das Edge Functions (D-38, P-38)

`avaliacao-reconducao`, `relatorio-lacunas` e `scopus-buscar` **só respondem a usuário autenticado com perfil** (cabeçalho `Authorization: Bearer <token do usuário>`; o token é validado com `auth.getUser()` e o perfil é lido em `profiles`). Sem login: **401**; usuário sem perfil ou com papel desconhecido: **403**. A regra está em um módulo único, `supabase/functions/_shared/auth.ts`, com testes (`src/lib/reconducao/auth-edge.test.ts`).

- Os dados são lidos **como o próprio usuário** (a RLS vale); a chave de serviço serve só para ler o perfil de quem chama.
- `avaliacao-reconducao`: o **docente** recebe os cards gerais e só a **própria** avaliação na lista (D-25), agora também no servidor.
- `relatorio-lacunas`: o **docente** recebe 403 (ele vê só as lacunas dos próprios registros, calculadas no navegador).
- Antes (até 21/11/2026), as duas primeiras caíam na chave de serviço quando não vinha o cabeçalho e devolviam todos os dados a qualquer chamada anônima.

### Fechamento anual do login dos docentes (D-47, H-36, F-06)

Todo ano, em **31/12 às 23:59:59 (America/Sao_Paulo)**, o login dos docentes fecha e só volta quando a coordenação ou o suporte libera. Só o papel `docente` é afetado; suporte, coordenador, auxiliar e capes continuam entrando.

- **Estado:** `ppg_configuracoes.docentes_liberados_ate` (instante). Fechado = `now() >= docentes_liberados_ate`. Não há cron: o bloqueio vale no instante certo mesmo que nada rode. Valor inicial: 31/12/2026 23:59:59.
- **Liberar:** `liberar_login_docentes()` (suporte e coordenador; `anon` sem EXECUTE) grava o próximo 31/12 23:59:59, então o fechamento do ano seguinte é automático. A chave do header só libera; não bloqueia manualmente.
- **Leitura:** `login_docentes_status()` devolve `{liberado, libera_ate, agora}` (a tela de login precisa dela antes da sessão; não expõe dado pessoal). O navegador usa a hora do servidor, não a do computador.
- **Camadas:** (1) RLS: `get_user_role()` devolve `docente_bloqueado`; (2) Auth Hook `custom_access_token` (`hook_bloqueia_login_docentes`) recusa login e renovação de token do docente; (3) Edge Functions respondem **403** ao docente (`_shared/auth.ts`) e `signup-docente` recusa cadastro; (4) navegador: faixa de aviso nos 7 últimos dias, logout na hora do fechamento e aviso na tela de login.
- **Hook habilitado em produção (09/12/2026):** Authentication → Hooks → Custom Access Token → `public.hook_bloqueia_login_docentes`. Confirmado nos logs do Auth: `Hook ran successfully` (`error: null`) em login por senha e em renovação de token. Testado em produção com uma docente real durante um fechamento simulado (09/12/2026): o hook recusou o login com 403 e a mensagem em português; o suporte continuou entrando (ver H-36 no backlog). É passo manual, não vem da migration nem do `config.toml`: se o projeto for recriado, habilitar de novo. Não usar `supabase config push` para isso, porque ele sobrescreveria `site_url`, URLs de redirecionamento, confirmação de e-mail e MFA com os valores do `config.toml` local. Ele é *fail-open* (erro libera), para nunca trancar a coordenação. Sem o hook, a RLS e o navegador ainda barram o docente, mas o token vigente (até 1 h) continua lendo tabelas com leitura aberta.

> **Regra Obrigatória:** Segredos de serviços externos de backend (como a chave da Elsevier) nunca devem ser injetados em variáveis de ambiente do cliente e nunca devem ser trafegados para o navegador.
