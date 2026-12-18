# Backlog do MVP — PPG-DCEM

Versão: 1.3 · 2026-11-04 · Formato: histórias no padrão "Como [ator], quero [ação], para [benefício]", com critérios em Given/When/Then.

Fluxos de aceite (D-08):
- **F-01** O docente importa o próprio Lattes e confirma seus vínculos.
- **F-02** O docente edita uma publicação em que é coautor.
- **F-03** A coordenação define o orientador de um discente sem orientador.
- **F-04** Os indicadores ADE e DPI batem com o cálculo manual em três docentes reais.
- **F-05** A coordenação gera o relatório de lacunas sem registros órfãos.
- **F-06** Em 31/12 às 23:59:59 o login dos docentes fecha; a coordenação reabre pelo switch do header (H-36).
- **F-07** O docente ou auxiliar clica em "Esqueceu a senha?", informa e-mail ou CPF e vê sempre a mesma resposta; a coordenação ou o suporte vê o pedido em "Pedidos de senha", confere a identidade, gera a senha provisória e envia por e-mail ou copia; a pessoa entra com ela e é obrigada a criar a própria senha (H-37).

## Épicos
- **E-01 Vínculos** (corrige P1 do diagnóstico): H-01, H-02, H-03, H-06.
- **E-02 Edição pelo docente**: H-04, H-05.
- **E-03 Import Lattes em duas etapas**: H-04.
- **E-04 Cálculo confiável**: H-07, H-08.
- **E-05 Conformidade CAPES no MVP**: H-09, H-10.
- **E-06 Visão restrita do docente e status do discente**: H-11 a H-32.

## Histórias

| ID | História | Épico | Fluxo | Prioridade | Status |
|---|---|---|---|---|---|
| H-01 | Como docente, quero me definir como orientador de um discente sem orientador, para editar seus dados sem depender da coordenação. | E-01 | F-03 | 1 | **Em validação** (código, testes e migração aplicada; falta verificar F-03 com cada papel) |
| H-02 | ~~Como docente, quero me incluir como coorientador de um discente já orientado, para registrar minha participação.~~ **Substituída pela D-25:** o docente não se vincula como coorientador; a coordenação cria o vínculo pela tela Orientações. | E-01 | — | 1 | **Substituída** (D-25). A regra de que coorientação não conta nos cálculos (D-19) segue valendo |
| H-03 | Como coordenador, quero alterar o orientador principal de um discente, para corrigir vínculos. | E-01 | F-03 | 1 | **Em validação** (caminho já existia pelo formulário; agora coberto por teste e pela RLS) |
| H-04 | Como docente, quero importar meu Lattes e confirmar apenas os meus vínculos antes da gravação, para não depender de busca por sobrenome. | E-03 | F-01 | 2 | Não iniciada |
| H-05 | Como docente coautor, quero editar uma publicação em que sou coautor, para manter os dados corretos. | E-02 | F-02 | 2 | Não iniciada |
| H-06 | Como sistema, não quero vincular publicações ao docente só pelo sobrenome, para evitar atribuições erradas. | E-01 | F-01 | 1 | **Em validação** (código e testes prontos; ver P-13) |
| H-07 | Como coordenador, quero que ADE e DPI sejam conferidos com o cálculo manual em docentes reais, para confiar nos números. | E-04 | F-04 | 2 | Não iniciada |
| H-08 | Como coordenador, quero que o relatório de lacunas não tenha registros órfãos, para ter um painel confiável. | E-04 | F-05 | 2 | Não iniciada |
| H-09 | Como coordenador, quero cadastrar as linhas de pesquisa e vinculá-las a projetos e docentes, para comprovar coerência (item 1.1.1). | E-05 | — | 2 | Não iniciada |
| H-10 | Como coordenador, quero registrar o texto do item 1.3 (políticas afirmativas), para cumprir o requisito obrigatório em 2025–2028. | E-05 | — | 1 | **Em validação** (código, testes e migração aplicada; falta redigir o texto, P-09) |
| H-11 | Como docente, quero ver nas Lacunas só os números relacionados a mim, em todos os cards. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-12 | Como docente, quero ver no Credenciamento os 5 cards gerais e só o meu nome na lista. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-13 | Como docente, quero que o CPF e o SIAPE dos outros docentes não apareçam para mim, e só editar a minha identificação. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-14 | Como docente, quero ver só os discentes que oriento, que coorienta e os sem orientador (para assumir). | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-15 | Como coordenador, quero registrar a data de conclusão do discente e ter o status (Em andamento, Titulado, Desligado) definido por ela. | E-06 | — | 1 | **Em validação** (código e testes prontos; migração `20261105120000` aplicada em 04/11) |
| H-16 | Como docente, quero ver só as minhas orientações e coorientações, com o tipo em badge, a coluna Término e "—" quando não há data. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-17 | Como docente, não quero a coluna Ações nas Linhas de Pesquisa. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-18 | Como docente, quero ver os projetos que coordeno e aqueles em que participo, e editar só os que coordeno. | E-06 | — | 1 | **Em validação** (código e testes prontos; migração `20261105130000` aplicada em 04/11) |
| H-19 | Como docente, quero ver e fazer CRUD só nas minhas publicações. | E-06 | — | 1 | **Em validação** (código e testes prontos) |
| H-20 | Como docente, quero ver e fazer CRUD só nas minhas produções técnicas. | E-06 | — | 1 | **Em validação** (código e testes prontos; migração `20261105130000` aplicada em 04/11) |
| H-21 | Como docente, quero ver e fazer CRUD só nas minhas patentes. | E-06 | — | 1 | **Em validação** (código e testes prontos; migração `20261105130000` aplicada em 04/11) |
| H-22 | Ajustes visuais: Atuação Profissional de Egressos à esquerda e sem o ícone de estrelinhas no Impacto Social. | E-06 | — | 2 | **Em validação** (código e testes prontos) |
| H-23 | Como coordenação e docentes, quero que todos os campos de data mostrem e aceitem só o ano, e que o início da orientação venha do ingresso do discente. | E-06 | — | 1 | **Em validação** (código e testes prontos; sem migração) |
| H-24 | Como coordenação e docentes, quero início/término e ingresso/conclusão em mês e ano, com o status mudando no próprio mês do término. | E-06 | — | 1 | **Em validação** (código no ar desde 19/11; migração `20261119120000` e conversão dos dados aplicadas em 19/11) |
| H-25 | Como coordenação e docentes, quero cadastrar IC, IT e IE em Orientações ou em Iniciações e ver o mesmo registro nas duas telas. | E-06 | — | 1 | **Em validação** (código no ar e migração `20261119130000` aplicada em 19/11) |
| H-26 | Como docente, quero importar meu Lattes e ver meus alunos em andamento (de qualquer ano), meus formados (como Titulados e Egressos) e meus projetos. | E-06 | — | 1 | **Publicada** (migração aplicada; falta o docente reimportar e conferir) |
| H-27 | Como coordenação, quero cadastrar o período de avaliação e a janela do Lattes, e trocar de quadriênio sem alterar o código. | E-06 | — | 1 | **Publicada** (migração aplicada e Edge Function reimplantada; falta a coordenação conferir a tela Configurações) |
| H-28 | Como coordenação, quero filtrar docentes, discentes e egressos por período (ex.: 2021–2023). | E-06 | — | 2 | **Publicada** (filtros em Docentes, Discentes e Egressos, com impressão) |
| H-29 | Como coordenação e docente, quero registrar início, término previsto e conclusão do mestrado e do doutorado de cada aluno, com o egresso criado na conclusão e separado por curso, e um aluno que é egresso do mestrado e segue em andamento no doutorado. | E-06 | — | 1 | **Publicada** (21/11: código, migração `20261121120000` e separação das 2 fichas aplicados; falta a coordenação preencher as datas reais, P-33) |
| H-30 | Como coordenação, quero que a avaliação do docente siga a IN 02/2026 (janela dos 4 anos anteriores, PDQ = 2×ATD + DPIDE1 + DPTDE1, nota de corte anual nas Configurações, inicial 1,0). | E-06 | — | 1 | **Publicada** (21/11: código, migração `20261121130000` e Edge Function aplicados); atribuição §7º, desempate, 20% e vereditos da IN prontos (D-41), publicados em 22/11 (migração `20261123120000`); interpretações do PDQ e padrões da IN confirmados (D-42); falta preencher Qualis/coautorias (P-39) |
| H-31 | Como coordenação e docente, quero os campos e vínculos que faltam nas telas (ementa, descrição da linha, fator de impacto, classificações, financiadores, iniciação com datas, vínculo linha–projeto–discente–produção). | E-06 | — | 2 | **Publicada** (21/11: campos, classificações e vínculos); datas da iniciação publicadas (22/11, migração `20261122130000` aplicada); produção do discente na orientação e discentes em patentes/eventos/produção técnica publicados em 22/11 (D-41) |
| H-32 | Como coordenação, quero o perfil de coordenador adjunto, docentes em ordem alfabética e indicadores do programa separados dos do docente. | E-06 | — | 3 | **Publicada** (22/11: coordenador adjunto, ordem alfabética e Desempenho dos Docentes; migração `20261122140000` aplicada) |
| H-33 | Como docente, quero que o import do Lattes traga o título da dissertação/tese e da IC, minhas patentes (com vínculo a mim), todas as minhas IC por aluno, e não traga alunos de outros programas. | E-06 | — | 1 | **Código pronto** (D-43, D-44; origem: relato do docente Euler, 27/11). Migrações `20261128120000` e `20261128130000` **aplicadas em 28/11**; falta o deploy do código e o docente reimportar o Lattes |
| H-34 | Como docente, quero que o campo "Projeto de pesquisa vinculado" mostre só os projetos meus (e dos autores da publicação), não todos os do programa. | E-06 | — | 1 | **Código pronto** (sem migração) |
| H-35 | Como coordenação e docente, quero que, ao alterar o ingresso ou a conclusão do aluno em Discentes, o início e o término da orientação mudem sozinhos, sem redigitar em Orientações. | E-06 | — | 1 | **Código pronto** (D-46; origem: relato do docente Euler, 09/12). Migração `20261202120000` (gatilho); atualização das orientações atuais só após conferir a prévia do script |
| H-36 | Como coordenação, quero que o login dos docentes feche sozinho em 31/12 às 23:59:59 e que eu o reabra por um switch no header quando terminar a avaliação, para que só a coordenação mexa nos dados durante a avaliação. | E-06 | — | 1 | Em implementação (D-47). Migração, Auth Hook (passo manual no painel), Edge Functions e front |
| H-37 | Como docente ou auxiliar que esqueceu a senha, quero pedir uma nova na tela de login e, como suporte ou coordenador, quero gerar uma senha provisória aleatória e entregá-la por e-mail ou copiando, para que ninguém fique sem acesso. | E-06 | — | 1 | Em implementação (D-48). Migração, Edge Function e front |
| H-38 | Como PO, quero que o banco só entregue ao docente o que ele pode ver: logs, auditoria e e-mails de contas só para a gestão, e CPF, e-mail e Lattes em tabelas próprias, para proteger os dados pessoais reais (LGPD). | E-06 | — | 1 |

## Critérios de aceite das histórias de prioridade 1

> Derivados em 2026-11-04 de D-11 e D-12, porque o backlog v1.0 anuncia critérios em Given/When/Then mas não os traz. **Coordenação: confirmar ou ajustar.** Os testes citam o ID da história.

**H-01 — Docente se define orientador**
- Dado um discente sem orientador, quando o docente aciona "Assumir orientação", então `discentes.docente_orientador_id` passa a ser o docente e o texto do orientador acompanha.
- Dado um discente que já tem orientador, quando o docente tenta assumir, então nada é alterado (a ação nem aparece; quem vincula coorientador é a coordenação, D-25).
- Depois de assumir, o docente passa a poder editar o discente.
- O import Lattes só define orientador principal a partir de orientação principal (coorientação não define).
- Testes: `permissoes.test.ts` (P-06, H-01), `vinculos-orientacao.test.ts` (H-01), `AcoesVinculoOrientacao.test.tsx`, `gravar-vinculos.test.ts` (H-01/H-02).
- Também registra a orientação principal em `orientacoes` (D-20), para contar nos indicadores.
- Import por docente (P-15, D-22): o discente criado sem orientador deixa de ser barrado; se não puder ser criado, a orientação não é gravada e o erro é reportado.
- Banco: migrações `20261104120000_discentes_docente_assume_orientacao.sql` e `20261104140000_discentes_insert_docente_sem_orientador.sql` (aplicada em 04/11).

**H-02 — Substituída (D-25)**
- O docente **não** se inclui como coorientador. A coordenação registra a coorientação pela tela Orientações (orientação do docente com o discente, sem ser o orientador principal).
- Mantidos: ser coorientador não dá permissão de editar o discente (D-24) e coorientação não entra em ORI, ATD, SO, PSA e DP4A (D-19). Testes: `principal.test.ts`, bloco P-12 de `indicadores.test.ts` e `AcoesVinculoOrientacao.test.tsx` (sem ação de coorientador).

**H-03 — Coordenação altera o orientador principal**
- Dado um discente (com ou sem orientador), quando a coordenação escolhe outro docente no formulário, então o orientador principal e o texto do orientador são atualizados (F-03).
- O docente nunca troca o orientador principal: o formulário só oferece ele mesmo e a RLS exige `docente_orientador_id` = docente após o UPDATE.
- O auxiliar também altera (D-21). Na troca, a orientação em andamento do anterior é encerrada como cancelada e o novo ganha a principal (D-23).
- Testes: `orientador-form.test.ts`, `permissoes.test.ts` (H-03).

**H-06 — Sem vínculo só por sobrenome**
- Dado um autor "Sobrenome, Iniciais" (ex.: `Silva, R.`), então não é sugerido nem vinculado a docente de mesmo sobrenome.
- Dois sobrenomes sem o primeiro nome também não bastam.
- Continuam casando: nome completo, ordem trocada com vírgula, primeiro nome + sobrenome com inicial do meio, acentos e caixa.
- No import (`resolucao-vinculos.ts`), sobrenome + inicial segue como sugestão não pré-aceita (ver P-13).
- Testes: `matching-docentes.test.ts` (H-06), `resolucao-vinculos.test.ts` (H-06).

**H-10 — Texto do item 1.3**
- Dado um coordenador (ou suporte), quando salva o texto, então ele fica gravado (uma linha por chave) e aparece para todos; sem cálculo.
- Docente, auxiliar e capes só leem. Limite de 4000 caracteres, sem truncar.
- Testes: `politicas-afirmativas.test.ts`, `ppg-textos.test.ts`, `PoliticasAfirmativasEditor.test.tsx`, `permissoes.test.ts` (H-10).
- Banco: migração `20261104130000_ppg_textos_item_1_3.sql` (aplicada em 04/11). Tela: `/politicas-afirmativas`.

**Falta para o DoD de todas:** teste funcional no sistema real com cada papel (docente assume um discente sem orientador; docente não troca orientador de outro; coordenação define/troca orientador, F-03; import de Lattes por docente com discente novo; coordenação salva o texto do item 1.3) e o commit citando o ID. As três migrações já foram aplicadas (04/11).

## Critérios de aceite: visão restrita do docente e status do discente (D-25, D-26)

> Em todas, suporte, coordenador e auxiliar mantêm os mesmos poderes. A restrição é **de interface**: a RLS ainda deixa qualquer autenticado ler (P-20).

**H-11 — Lacunas do docente.** Docente vê, em todos os cards, só os números do próprio cadastro: ele, seus discentes (orientados e coorientados), suas orientações, publicações vinculadas, projetos que coordena ou em que participa e, nas tabelas com nome em texto (eventos, mobilidade, patentes, premiações, produção técnica), os registros em que o nome dele aparece por extenso (casamento estrito da H-06). Docente sem cadastro vinculado vê tudo zerado. O relatório do docente é calculado no navegador (a Edge Function calcula tudo). Testes: `lacunas/escopo-docente.test.ts`, `services/lacunas-docente.test.ts`, `pages/Lacunas.test.tsx`.

**H-12 — Credenciamento do docente.** Vê os 5 cards gerais do programa e na lista só a própria linha, também na impressão e na exportação. Sem cadastro vinculado, lista vazia. Testes: `reconducao/escopo-docente.test.ts`, `pages/Reconducao.test.tsx`.

**H-13 — Dados pessoais de docentes.** CPF e SIAPE (a solicitação dizia "CIAP"; assumido SIAPE) só aparecem para o próprio docente na tabela e no modal de detalhes; a busca por CPF/SIAPE também não revela os de outros. O botão "Editar Identificação" só aparece para o próprio docente e para a coordenação. Testes: `permissoes.test.ts` (D-25), `DocenteContato.test.tsx`, `VisualizarDocenteDialog.test.tsx`.

**H-14 — Discentes do docente.** Vê os que orienta, os que coorienta (orientação dele com o discente) e os sem orientador (para poder assumir, H-01). A coluna CPF não quebra linha. O docente não tem ação de se incluir como coorientador. Testes: `discentes/visibilidade.test.ts`, `AcoesVinculoOrientacao.test.tsx`.

**H-15 — Status e data de conclusão do discente.** Só três status: Em andamento, Titulado, Desligado. Sem data de conclusão ou data futura = Em andamento; data de hoje ou passada = Titulado; Desligado é marcado à mão e prevalece. O status é recalculado na leitura (uma data futura vira passada com o tempo). Dados antigos só com `ano_conclusao` e status concluído/titulado continuam titulados. Testes: `discentes/status.test.ts`. Banco: migração `20261105120000_discentes_data_conclusao_e_status.sql` (coluna `data_conclusao`, status antigos mapeados, CHECK recriada), aplicada em 04/11.

## Critérios de aceite: visão restrita do docente em Orientações, Linhas, Projetos, Publicações, Patentes e Produção Técnica (D-27)

> Suporte, coordenador e auxiliar mantêm os mesmos poderes. Restrição de leitura **só de interface** (P-20).

**H-16 — Orientações.** Docente vê só as orientações e coorientações com o `docente_id` dele. Tipo em badge (Mestrado e Doutorado com cores diferentes). Coluna Término ao lado de Início. Início, Término e Status mostram "—" quando não há data (Status só se também não houver cancelamento). Datas completas em dd/mm/aaaa. Testes: `orientacoes/exibicao.test.ts`, `pages/Orientacoes.test.tsx`.

**H-17 — Linhas de Pesquisa.** Docente não vê a coluna Ações (`ocultarAcoesParaDocente` no `CrudPage`). Teste: `pages/AjustesVisuaisTabelas.test.tsx`.

**H-18 — Projetos.** Docente vê os que coordena e os em que participa; edita e apaga só como coordenador; como participante apenas visualiza. RLS de UPDATE ajustada na `20261105130000`. Testes: `projetos/visibilidade.test.ts`, `permissoes.test.ts` (D-27).

**H-19 — Publicações.** Docente vê só as vinculadas a ele (incluindo as compartilhadas com coautores docentes). Ao salvar, o docente é sempre vinculado à própria publicação (senão ela some da lista). As regras de limite do Nível 2 e 3 seguem olhando todas as publicações. Testes: `publicacoes/visibilidade.test.ts`, `pages/PublicacoesVisaoDocente.test.tsx`.

**H-20 e H-21 — Produção Técnica e Patentes.** Tabelas de vínculo `producao_tecnica_docentes` e `patentes_docentes`. Docente vê só os vinculados a ele; cria (o vínculo dele é gravado antes dos impactos sociais) e edita/apaga só os vinculados. A coordenação escolhe os docentes autores no formulário (sugestão pelo nome em `autores`). Os registros existentes ficam sem vínculo até a coordenação vincular (P-25). Testes: `registros/visibilidade.test.ts`, `services/vinculos-docentes-registro.test.ts`, `pages/AutoriaDocente.test.tsx`, `permissoes.test.ts`.

**H-22 — Visuais.** Atuação Profissional (Egressos) alinhada à esquerda; sem o ícone Sparkles no título dos registros de Impacto Social. Teste: `pages/AjustesVisuaisTabelas.test.tsx`.

**H-23 — Datas só com o ano (D-28).** Seletor de ano em: Discentes (ingresso, conclusão), Egressos (ingresso, titulação), Orientações (início, término), Projetos de Pesquisa (início, término) e Eventos (campos Local e Ano, gravados em `local_data` como "Local - AAAA"). Tabelas, diálogos e impressões mostram só o ano; sem ano aparece o traço. Ao escolher o discente na orientação, o início vem do ano de ingresso dele (editável). Status: sem ano de conclusão/término, ano atual ou futuro = em andamento; ano anterior ao atual = titulado (discente) ou concluída (orientação). Registros antigos (dia/mês/ano) continuam no banco e são lidos pelo ano; ao salvar, gravam só o ano. Testes: `lib/datas/ano.test.ts`, `lib/discentes/status.test.ts`, `lib/orientacoes/status.test.ts`, `lib/orientacoes/inicio.test.ts`, `lib/eventos/local-ano.test.ts`.

**H-24 — Mês e ano (D-29).** Seletor de mês/ano em Orientações (início, término), Projetos (início, término) e Discentes (ingresso, conclusão); gravado `AAAA-MM`, exibido `MM/AAAA`. Só o ano (dado antigo e Lattes) vale como fevereiro. Status: concluída/titulado a partir do próprio mês do término/conclusão; mês futuro ou sem término = em andamento; sem início e sem término, o status mostra o traço. Início da orientação vem do ingresso do discente (com o mês). Egressos e Eventos seguem só com o ano (D-28). Banco: a função `parse_data_fim_orientacao` devolve o dia 1º do mês (migração `20261119120000`). Testes: `lib/datas/mes-ano.test.ts`, `lib/discentes/status.test.ts`, `lib/orientacoes/status.test.ts`, `lib/orientacoes/inicio.test.ts`, `components/crud/MesAnoPicker.test.tsx`.

**H-25 — Iniciação sincronizada (D-30).** Orientações ganha os tipos Iniciação Tecnológica e Iniciação em Extensão (junto da Científica). O banco sincroniza as duas telas (criar, alterar, apagar): tipo, discente, orientador e ano se espelham; título e fomento só existem em Iniciações; término e meses só em Orientações. SO e DP4A ignoram IC/IT/IE; NICT soma só IC e IT. Import do Lattes: o parser lê a IC concluída (antes descartada) e a IC é espelhada em Iniciações pelo banco; IT e IE não existem no Lattes. Testes: `lib/orientacoes/tipos.test.ts`, `lib/capes/indicadores.iniciacao.test.ts`, `lib/lattes/parser-iniciacao.test.ts`. Análise e decisões da coordenação em `docs/iniciacao-cientifica-orientacoes-e-indicadores.md`.

**H-33 — Correções do import após o teste do docente Euler (D-43, D-44).** (1) O título da dissertação/tese e da IC passa a ser gravado em `orientacoes.titulo_trabalho` (antes só ia para o texto de `observacoes`); os gatilhos espelham o título com `iniciacao_cientifica.titulo` nos dois sentidos, com backfill (migração `20261128130000`). (2) IC: ficha de discente de **Graduação** própria, nunca marca mestrando/doutorando como Titulado; várias IC do mesmo aluno viram várias orientações (chave inclui o título); a conclusão da ficha é a da IC mais recente. (3) Orientação de mestrado/doutorado de **outro programa** (curso/instituição do Lattes) não é importada; aparece como "outro programa" no resumo. (4) Patentes: o parser lê `DATA-PEDIDO-DE-DEPOSITO` e `DATA-DE-CONCESSAO` (os atributos `ANO-*` não existem no XML), a patente entra se qualquer ano relevante cai na janela, grava `ano_deposito` e o **vínculo docente–patente** (e docente–produção técnica), sem o qual o docente não a vê (D-27). UPDATE barrado por RLS passa a aparecer como erro. (5) Projetos: o docente vira participante mesmo quando o projeto já existe com outro coordenador. A RLS de `projetos_participantes` em produção já estava correta; a migração `20261128120000` só alinha o repositório com o banco (as migrações antigas a deixavam só para `admin`/`editor`). (6) O import não sobrescreve início, término, título nem observações preenchidos à mão (D-34); conclui a orientação em andamento em vez de duplicá-la. Testes: `lib/lattes/gravar-importacao-docente.test.ts`, `patentes-import.test.ts`, `programa.test.ts`, `parser-orientacoes.test.ts`. Conferência dos dados já importados: `supabase/scripts/20261128_p42_limpeza_pos_import.sql` (só relatório).

**H-34 — Projeto vinculado só com os projetos relevantes.** `projetosParaVinculo` (`lib/projetos/visibilidade.ts`): o docente vê os projetos que coordena ou em que participa e os dos docentes autores do registro; a coordenação vê todos, com esses primeiro; o projeto já gravado sempre aparece. Aplicado em Publicações, Orientações, Patentes, Produção Técnica, Iniciações e Discentes (campo "Projeto de pesquisa vinculado"; o orientador do discente conta como docente do registro). Também: filtro "Graduação (IC)" em Discentes e cadastro rápido de aluno sem bloquear homônimo de outro curso (D-35).

**H-35 — Datas do discente refletem na orientação (D-46).** Gatilho `AFTER UPDATE OF data_ingresso, ano_conclusao` em `discentes` (migração `20261202120000`, `SECURITY DEFINER`): copia `data_ingresso` para `orientacoes.inicio` e `ano_conclusao` para `orientacoes.fim` da orientação principal, não cancelada, de Mestrado/Doutorado do mesmo curso. Ingresso vazio não apaga o início; conclusão vazia limpa o término. Coorientações, canceladas, Graduação/IC e Pós-Doutorado não mudam. O status da orientação e o egresso (D-35) seguem pelos gatilhos existentes. Em Orientações, o formulário avisa que início/término seguem o cadastro do discente. Regra de lacuna `orientacao_datas_divergentes_do_discente` aponta o que escapar. Script `supabase/scripts/20261209_h35_datas_orientacoes_de_discentes.sql`: prévia (só SELECT) e atualização das orientações atuais, que só roda depois que a coordenação confere a prévia. Import do Lattes corrigido para não duplicar mestrado/doutorado já cadastrado (`escolherOrientacaoDoPar` em `lib/lattes/gravar.ts`); script `20261209_h35_remover_orientacoes_duplicadas.sql` (prévia com ROLLBACK; só remove a duplicada que passa nas 4 verificações) deve rodar antes do de datas. Complemento (migração `20261209120000`): a cascata também vale para discente sem curso cadastrado quando ele só tem um curso nas orientações; a Edge Function `relatorio-lacunas` passou a ter as mesmas 38 regras (teste de paridade `lacunas/paridade-edge.test.ts`). Pendências de decisão da coordenação em P-43; varredura do que ficou fora em P-44.
*Critério de aceite:* (1) editar ingresso/conclusão de um mestrando em Discentes e abrir Orientações mostra as mesmas datas; (2) a coorientação e a orientação do orientador anterior não mudam; (3) docente que não é dono da orientação (coorientador) também propaga; (4) IC e Graduação não são tocadas; (5) Indicadores CAPES passam a refletir a data corrigida. *Fluxo de aceite:* F-03 (vínculo discente–orientação) e F-04 (indicadores).

**H-36 — Fechamento anual do login dos docentes (D-47).** Fluxo F-06: (1) até 31/12 o docente entra e edita; de 24/12 a 31/12 vê uma faixa avisando do fechamento; (2) em 31/12 às 23:59:59 (America/Sao_Paulo) a sessão do docente cai e o login é recusado com mensagem clara, mesmo com a aba aberta; (3) suporte, coordenador, auxiliar e capes continuam entrando e avaliando; (4) no header, coordenador e suporte veem um switch (no lugar do badge do quadriênio) que, desligado, mostra "docentes fechados"; ao ligar, um modal pede confirmação e informa até quando fica aberto (próximo 31/12 23:59:59); (5) ligado, o switch fica desabilitado (só libera). *Critério de aceite:* (a) docente logado às 23:59:59 é deslogado e não consegue entrar de novo; (b) nem um JWT ainda válido lê ou grava como docente; (c) cadastro de docente novo é recusado enquanto fechado; (d) docente sem permissão para liberar não consegue chamar a função (nem `anon`); (e) depois de liberar, o docente volta a entrar e o fechamento seguinte é o próximo 31/12 23:59:59; (f) o coordenador nunca fica sem acesso, nem se o hook falhar. Testes: `lib/login-docentes/fechamento.test.ts`, `services/login-docentes.test.ts`, `hooks/use-login-docentes.test.tsx`, `reconducao/auth-edge.test.ts`, `components/LoginDocentesSwitch.test.tsx`, `components/ui/sidebar-responsive.test.tsx` (header) e `pages/Login.fechamento.test.tsx`. *Implantação (09/12/2026):* migration aplicada, 4 Edge Functions reimplantadas (`admin-usuarios`, `avaliacao-reconducao`, `scopus-buscar`, `relatorio-lacunas`), frontend publicado e Auth Hook `custom_access_token` habilitado e respondendo (logs do Auth). Verificado em produção: `anon` lê `login_docentes_status()` e não executa `liberar_login_docentes()`; com o fechamento simulado (transação revertida) o hook devolve 403 ao docente e passa o coordenador, e `get_user_role()` vira `docente_bloqueado`. *Janela de teste em produção (09/12/2026, ~6 min, das 23:51 às 23:58 de Brasília):* com `docentes_liberados_ate` colocado no passado e uma docente real participando, os logs do Auth e a conferência dela mostraram: (a) a sessão aberta terminou 41 s depois do fechamento; (b) cinco tentativas de login recusadas pelo hook com 403 e a mensagem "O acesso dos docentes está fechado para a avaliação. Aguarde a liberação da coordenação."; (c) o aviso apareceu na tela de Login e o link "Cadastre-se" sumiu; (d) o suporte entrou normalmente com o login fechado; (e) o suporte reabriu pela chave do header, o estado voltou ao 31/12/2026 23:59:59 (com `docentes_liberados_por` e `docentes_liberados_em` registrados) e a docente voltou a entrar. Critérios (a), (d), (e) e (f) exercitados com conta real. Ressalva: o fechamento do teste valeu para os 5 docentes (o estado é global; ninguém mais estava ativo), e o log do Auth não distingue a queda automática de um clique em "Sair".

**H-37 — "Esqueceu a senha?" com senha provisória (D-48).** Fluxo F-07. Tela pública `/esqueci-senha` (e-mail ou CPF, resposta sempre igual); fila `pedidos_reset_senha` (um aberto por conta; só suporte e coordenador leem); página "Pedidos de senha" com contador no menu, botões "Gerar senha provisória" e "Dispensar"; painel da senha com "Copiar" e "Enviar por e-mail"; Edge Function `definir-senha-provisoria`; troca obrigatória em `/trocar-senha`, com `get_user_role()` devolvendo `senha_pendente` até a troca. *Critério de aceite:* (1) e-mail ou CPF de conta existente e de conta inexistente dão a mesma resposta; (2) só docente e auxiliar abrem pedido, e repetir o pedido não cria outro; (3) só suporte e coordenador leem a fila, geram e dispensam; (4) gerar a senha encerra o pedido, derruba as sessões e invalida a senha antiga; (5) com a senha provisória, nenhuma tela de dados abre (guard do front) e o banco recusa qualquer escrita (papel `senha_pendente`); a leitura segue a política atual das tabelas (P-45); (6) nem a pessoa nem a coordenação limpam a marca pela API, só a troca de senha; (7) a senha nunca é gravada em log nem em auditoria; (8) conta de suporte ou coordenação não recebe senha provisória. Testes: `lib/senha-provisoria/*.test.ts`, `services/senhas.test.ts`, `pages/EsqueciSenha.test.tsx`, `pages/PedidosSenha.test.tsx`, `pages/TrocarSenha.test.tsx` e `components/SenhaProvisoria.test.tsx`. *Validação (18/12/2026):* a migração e 52 verificações rodaram no banco de produção dentro de um bloco que termina em erro (tudo desfeito; conferido que nada persistiu), com contas fictícias e simulação dos papéis `anon`, `authenticated` e `service_role`: 0 falhas. *Implantação:* as migrações `20261218120000_reset_senha_pedidos.sql` e `20261218130000_protege_campos_profiles.sql` foram aplicadas em produção em 18/12/2026 (a segunda fecha a escalada de papel, P-45a); a Edge Function `definir-senha-provisoria` ainda precisa ser implantada, e sem ela o botão "Gerar senha provisória" não funciona.

**H-38 — Leitura no banco (D-49, P-45b).** *Fase 1 (aplicada em produção em 18/12/2026, migração `20261218140000`):* `logs` só para suporte e coordenador; `scopus_val_log` só para a gestão; `profiles` só a própria linha mais a gestão. Critérios: docente, auxiliar (nos logs) e capes recebem 0 linhas; a gestão lê como antes; o login e a tela de usuários continuam funcionando. *Fase 2 (passo 1 aplicado em produção em 18/12/2026, migração `20261218150000`: tabelas novas, cópia conferida e `discentes.cpf_informado`; colunas antigas ainda abertas, mantidas em sincronia por gatilho temporário). Passo 2 (front e Edge Functions) escrito, ainda não publicado: aplicar antes a migração `20261218160000` (CPF único na tabela nova), depois publicar o front e reimplantar `admin-usuarios` e `relatorio-lacunas`; passos 2 e 3 aplicados e publicados em 18/12/2026. Passo 4 (migração `20261218170000`, validada em transação revertida e aplicada em produção em 18/12/2026; backup em `_bkp_d49_*`, apagar após o período de observação): backup em `_bkp_d49_*`, remove as colunas antigas e os gatilhos de sincronização, e reescreve `solicitar_reset_senha` e o gatilho do indicador:* CPF, e-mail e SIAPE de docentes e CPF de discentes em tabelas próprias (`docentes_dados_pessoais`, `discentes_dados_pessoais`); `id_lattes` e `bolsa_cnpq` seguem abertos (D-49, revisada). O docente lê só o próprio dado; o CPF do discente, só o orientador; `discentes.cpf_informado` (aberto) mantém a lacuna `discente_sem_cpf`. As telas Docentes, Discentes, Lacunas e impressão, as Edge Functions `relatorio-lacunas` e o cadastro rápido de aluno passam pelos serviços novos; backup e conferência de contagem antes de remover as colunas antigas. Critérios: docente lê 0 linhas dos dados pessoais alheios; a gestão lê tudo; as telas mostram os mesmos dados de antes para cada perfil.

**Impressão.** `/imprimir/<módulo>` aplica a mesma visão restrita (discentes, orientações, projetos, publicações, patentes, produção técnica). Testes: `impressao/escopo-docente.test.ts`, `pages/PrintViewDocente.test.tsx`.

## Requisitos não funcionais (pendentes)
- **RNF-01 LGPD:** dados pessoais, incluindo CPF de discentes. Depende de P-07 (responsável por backup e acesso). Sem história ainda.

## Definição de Pronto (DoD)
- Teste automatizado passando (`npm test`) e lint limpo (`npm run lint`).
- Regra de negócio atualizada em `docs/` quando mudou.
- Decisão nova registrada em `00-decisoes-e-pendencias.md`.
- Commit citando o ID da história.
- Verificado no fluxo de aceite correspondente com dados reais de forma controlada.

## Ordem sugerida
1. H-01, H-02, H-03, H-06 (vínculos, bloqueiam os cálculos).
2. H-04, H-05 (import e edição).
3. H-07, H-08 (validação dos números).
4. H-09, H-10 (conformidade CAPES).
