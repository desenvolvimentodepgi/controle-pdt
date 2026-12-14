# Documentação Técnica do Sistema — Controle de PDT

> **Objetivo:** Fornecer a desenvolvedores e mantenedores terceiros uma referência técnica completa da arquitetura, modelo de dados, regras de negócio, permissões, APIs e interface do sistema **Controle de PDT**.

---

## 1. Visão Geral e Stack Tecnológica

O **Controle de PDT** é uma aplicação web corporativa *full-stack* para gestão dos **Planos de Trabalho (PDT)** de unidades de saúde vinculadas a Contratos de Gestão, incluindo controle orçamentário anualizado, governança contratual, monitoramento de prazos (SEI/GTIC/GCG), trilha de auditoria e fluxo completo de **Revisões de PDT** (com versionamento histórico de linhas e geração de relatórios em PDF).

### Stack Principal (`package.json`)

| Camada | Tecnologia / Biblioteca | Versão | Uso no Projeto |
| :--- | :--- | :--- | :--- |
| Framework Web | Next.js (App Router + Turbopack em dev) | `^15.5.0` | Páginas SSR/Client e Route Handlers (`/api/*`) |
| UI Library | React / React DOM | `^19.0.0` | Componentização de interface |
| Linguagem | TypeScript | `^5.7.0` | Tipagem estática ponta a ponta |
| Estilização | Tailwind CSS (`@tailwindcss/postcss`) | `4.2.2` | Tokens e utilitários CSS (`src/app/globals.css`) |
| ORM & Banco | Prisma Client / Prisma CLI + PostgreSQL (Neon) | `^6.19.3` | Persistência relacional (`prisma/schema.prisma`) |
| Autenticação | `jose` (JWT HS256) + `bcryptjs` | `^6.2.18` / `^3.0.3` | Sessão via cookie `HttpOnly` e hash de senhas |
| Validação | `zod` | `^3.25.76` | Schemas compartilhados de entrada e domínio (`src/types/domain.ts`) |
| Gráficos | `recharts` | `^3.11.3` | Gráficos do Dashboard Gerencial |
| Relatórios PDF | `jspdf` + `jspdf-autotable` | `^4.2.1` / `^5.0.9` | Geração de PDFs de revisão no cliente (`src/lib/pdf-revisao.ts`) |
| Ícones | `lucide-react` | `^1.82.0` | Iconografia da interface |
| Execução de Scripts | `tsx` | `^4.19.0` | Seed e importação de planilhas |

---

## 2. Estrutura de Diretórios

```text
Controle_PDT/
├── prisma/
│   ├── schema.prisma              # Modelos PostgreSQL, relações e índices
│   ├── seed.ts                    # Seed de usuários iniciais e carga do geral_nova.json
│   ├── seed-data/geral_nova.json  # Snapshot JSON exportado da planilha base
│   └── dev.db                     # Arquivo SQLite legado (não utilizado pelo schema PostgreSQL atual)
├── scripts/
│   └── import-sheets.ts           # Parser/importador da aba 'Geral_Nova' (Google Sheets ou JSON local)
├── src/
│   ├── middleware.ts              # Guarda Edge de autenticação via cookie JWT (pdt_session)
│   ├── types/
│   │   └── domain.ts              # Enums, constantes, helpers de alteração e schemas Zod
│   ├── lib/
│   │   ├── auth.ts                # Hash bcrypt, assinatura/verificação JWT (jose) e cookies
│   │   ├── backup.ts              # Snapshot JSON completo no banco (BackupSnapshot, máx. 30)
│   │   ├── format.ts              # Formatação/parsing BRL, datas UTC/BRT, labels e cores de enums
│   │   ├── pdf-revisao.ts         # Gerador client-side de PDFs de revisão e parciais/negados
│   │   ├── permissions.ts         # Regras de autorização baseadas em papel (RBAC) e status
│   │   ├── prisma.ts              # Singleton do PrismaClient
│   │   ├── radar-acao.ts          # Consolidação do Radar de Vigências e Radar de Revisões
│   │   ├── service-taxonomy.ts    # De-para padronizado: Descrição -> Categoria/Objeto -> Subcategoria
│   │   └── sla-revisao.ts         # Cálculo de tempo de resposta GTIC (Ciclos 1 e 2) e prazo SEI/GCG
│   ├── components/
│   │   ├── AppShell.tsx           # Layout autenticado (topbar, sidebar, drawer mobile, nav inferior)
│   │   ├── ConfirmModal.tsx       # Modal reutilizável de confirmação de ações críticas
│   │   ├── RoleGuard.tsx          # Guarda declarativa de UI por lista de perfis permitidos
│   │   ├── StatusBadge.tsx        # Badges padronizadas por enum
│   │   ├── cadastro-unidades/     # Formulário modal e tipos de cadastro de unidades
│   │   ├── dashboard-gerencial/   # Filtros, Hero KPIs, gráficos, Radar, SLA e Matriz Financeira
│   │   ├── plano-trabalho/        # Combobox de serviços e painel expansível de itens da unidade
│   │   ├── revisao/               # Stepper, comparativo, timeline de auditoria e modais de workflow
│   │   └── unidade/               # Cabeçalho, seções de linhas, fatos relevantes, histórico e auditoria
│   └── app/
│       ├── layout.tsx             # RootLayout (lang="pt-BR", globals.css)
│       ├── globals.css            # Import Tailwind v4, fonte system-ui e .tabular-nums
│       ├── login/page.tsx         # Tela pública de autenticação
│       ├── (app)/
│       │   ├── layout.tsx         # Valida sessão ativa no servidor e envolve com AppShell
│       │   ├── page.tsx           # Painel Inicial (/)
│       │   ├── dashboard/         # Dashboard Gerencial (/dashboard)
│       │   ├── unidades/          # Plano de Trabalho (/unidades) e Detalhe (/unidades/[id])
│       │   ├── cadastro-unidades/ # Cadastro e Manutenção de Unidades (/cadastro-unidades)
│       │   ├── revisoes/          # Listagem (/revisoes), Abertura (/revisoes/nova) e Workspace (/revisoes/[id])
│       │   └── usuarios/          # Administração de Usuários e Backup (/usuarios)
│       └── api/                   # Route Handlers REST (Next.js App Router)
├── .env.example                   # Modelo de variáveis de ambiente
├── next.config.ts                 # Configuração Next.js
├── tsconfig.json                  # Configuração TypeScript
└── package.json                   # Scripts e dependências
```

---

## 3. Configuração de Ambiente, Banco e Seed

### Variáveis de Ambiente (`.env.example`)

- `DATABASE_URL`: string de conexão PostgreSQL com *connection pooling* (ex.: Neon `-pooler` com `sslmode=require`).
- `DIRECT_URL`: string de conexão direta PostgreSQL (sem `-pooler`), usada pelo Prisma CLI para `db push` / migrações.
- `JWT_SECRET`: segredo para assinatura HMAC-SHA256 (`HS256`) dos tokens de sessão. Exige **mínimo de 16 caracteres** em runtime (`src/lib/auth.ts` e `src/middleware.ts`; recomendado ≥ 32 caracteres aleatórios).
- `COOKIE_SECURE` *(opcional)*: força o atributo `secure` do cookie `pdt_session` (`"true"` / `"false"`). Quando omitido, assume `true` apenas quando `NODE_ENV === "production"`.

### Comandos Disponíveis (`package.json`)

```bash
npm run dev           # Sobe servidor de desenvolvimento (next dev --turbopack)
npm run build         # Executa prisma generate && next build
npm run start         # Inicia build de produção
npm run lint          # Executa next lint
npm run db:generate   # Gera o Prisma Client
npm run db:push       # Sincroniza prisma/schema.prisma com o PostgreSQL
npm run db:seed       # Executa prisma/seed.ts (usuários iniciais + importação geral_nova.json)
npm run import:sheets # Executa scripts/import-sheets.ts
```

### Seed Inicial (`prisma/seed.ts`)

1. Realiza `upsert` de 3 usuários base (um para cada perfil):
   - `analista@pdt.gov.br` (`ANALISTA`)
   - `revisao@pdt.gov.br` (`REVISAO_CONTRATOS`)
   - `diretor@pdt.gov.br` (`DIRETOR`)
   *(As senhas iniciais ficam definidas apenas no script `prisma/seed.ts` para ambiente de desenvolvimento/implantação inicial e devem ser alteradas em produção via `/usuarios`.)*
2. Invoca `importGeralNovaToDb(prisma)` (`scripts/import-sheets.ts`), carregando `prisma/seed-data/geral_nova.json` para popular `Unidade` e `LinhaPdt`.

---

## 4. Arquitetura de Autenticação e Controle de Acesso (RBAC)

### Fluxo de Autenticação

1. **Login (`POST /api/auth/login`)**: valida e-mail e senha com `LoginSchema`, busca o usuário por `email` (normalizado em minúsculas), verifica `user.active === true` e compara o hash `bcryptjs` (10 rounds).
2. **Sessão JWT (`src/lib/auth.ts`)**: assina um token `HS256` (`jose`) com validade de **24 horas** (`SESSION_MAX_AGE_SECONDS = 86400`), contendo `sub` (`user.id`), `name`, `email` e `role`, gravado no cookie `HttpOnly` `pdt_session` (`sameSite: "lax"`, `path: "/"`).
3. **Middleware Edge (`src/middleware.ts`)**: intercepta todas as rotas (exceto `_next/*`, `favicon.ico`, assets estáticos e `/api/auth/login`). Verifica a assinatura JWT no Edge (sem importar `bcryptjs`/`prisma`):
   - Se inválido/ausente em `/api/*`: retorna `401 Não autenticado`.
   - Se inválido/ausente em páginas: redireciona para `/login`.
   - Em `/login?session=invalid`: limpa o cookie `pdt_session`.
4. **Validação no Servidor (`requireAuthenticatedUser` / `requireActiveUser` e `src/app/(app)/layout.tsx`)**: além do JWT, os handlers e o layout autenticado consultam o registro no PostgreSQL para garantir que o usuário **ainda existe e continua com `active === true`**.

### Perfis de Acesso (`ROLES`) e Matriz de Permissões (`src/lib/permissions.ts`)

| Capacidade / Ação | `ANALISTA` (Analista Administrativo) | `REVISAO_CONTRATOS` (Setor de Revisão e Contratos) | `DIRETOR` (Diretor) |
| :--- | :---: | :---: | :---: |
| Leitura global (Dashboards, Unidades, Detalhes, SLA) | Sim | Sim | Sim |
| Criar, editar, ativar/inativar e arquivar Unidades | Sim | Não | Sim |
| Criar, editar completo e arquivar Linhas do PDT | Sim | Não | Sim |
| Atualizar os 5 campos contratuais da Linha do PDT | Sim | Sim | Sim |
| Criar, editar (próprio) e excluir (próprio) Fatos Relevantes | Sim *(edita/exclui qualquer)* | Sim *(próprios)* | Sim *(próprios)* |
| Iniciar nova Revisão e editar cabeçalho aberto | Sim | Não | Sim |
| Visibilidade na listagem de Revisões (`/api/revisoes`) | Todas | Apenas `EM_ELABORACAO` e `DEVOLVIDA_SETOR` | Todas |
| Adicionar, editar e remover itens em revisão aberta | Sim | Sim | Sim |
| Finalizar envio da revisão (`AGUARDANDO_RESPOSTA`) | Sim | Sim | Sim |
| Registrar envio para GCG (`dataEnvioGcg`) | Sim | Não | Sim |
| Correção pós-travamento (`POST /corrigir`) | **Exclusivo** | Não | Não |
| Devolver para o setor (`POST /devolver`, antes da GCG) | **Exclusivo** | Não | Não |
| Iniciar comparação e registrar retornos por item | Sim | Sim | Sim |
| Concluir revisão e aplicar alterações ao PDT | Sim | Sim | Sim |
| Gerenciar usuários e backups/CSV (`/usuarios`) | **Exclusivo** | Não | Não |

> **Observação sobre os 5 campos contratuais (`LINHA_CONTRACT_FIELDS`):** `statusContratoAtual`, `tipoContratoAtual`, `processoSeiContratacao`, `fornecedorNome` e `observacao`. Quando um usuário `REVISAO_CONTRATOS` chama `PATCH /api/linhas/[id]`, o backend rejeita com HTTP `403` qualquer payload que tente alterar outros atributos (como `valorAtual`, `custeio` ou `descricao`).

---

## 5. Modelo de Dados (`prisma/schema.prisma`)

```mermaid
erDiagram
    User ||--o{ RevisaoPdt : "cria (criadoPorId)"
    Unidade ||--o{ LinhaPdt : "possui"
    Unidade ||--o{ HistoricoLinhaPdt : "acumula"
    Unidade ||--o{ ItemRevisaoPdt : "participa"
    Unidade ||--o{ FatoRelevanteUnidade : "registra"
    Unidade ||--o{ AuditLog : "rastreia"
    LinhaPdt ||--o{ HistoricoLinhaPdt : "versiona"
    LinhaPdt ||--o{ ItemRevisaoPdt : "referencia (opcional)"
    RevisaoPdt ||--o{ ItemRevisaoPdt : "contem"
    RevisaoPdt ||--o{ HistoricoLinhaPdt : "gera"
    RevisaoPdt ||--o{ AuditLog : "rastreia"
```

### Entidades Principais

1. **`User`**: contas internas (`id`, `name`, `email`, `passwordHash`, `role`, `active`).
2. **`Unidade`**: unidade de saúde (`nome` único, `categoria` entre as 7 permitidas em `UNIDADE_CATEGORIAS`, `contratoGestao`, `aditivoAtual`, `vigenciaContratoGestao`, `ativa`, `archivedAt`).
3. **`LinhaPdt`**: linha de serviço vigente do PDT da unidade (`codigoLinha`, `area`, `descricao`, `custeio`: `REGULAR` | `INVESTIMENTO`, `quantidade`, `valorUnitario`, `valorAtual`, campos contratuais, `ativa`, `archivedAt`).
4. **`HistoricoLinhaPdt`**: snapshot imutável criado quando uma revisão concluída aprova alteração/exclusão de uma `LinhaPdt` (`aditivoReferencia`, `descricaoAnterior`, `custeioAnterior`, `valorAnterior`, `dataArquivamento`).
5. **`RevisaoPdt`**: processo formal de revisão de PDT vinculado a um `contratoGestao` e `aditivoAlvo`, com `tituloReferencia`, `processoSei`, `statusRevisao`, datas de ciclo de vida (`dataChegada`, `dataCriacao`, `dataEnvio`, `prazoRespostaSei`, `dataEnvioCorrecao`, `dataRetornoCorrecao`, `dataEnvioGcg`, `dataRetorno`), `observacaoGeral` e `archivedAt`.
6. **`ItemRevisaoPdt`**: item analisado na revisão (`origemItem`: `LINHA_ATUAL` | `SUGESTAO_INCLUSAO`, vínculo opcional `linhaPdtId`, `unidadeId`, `custeio`, `descricao`, `novaNomenclatura`, `quantidade`, `valorUnitario`, `valorVigente`, `valorProposto`, `diferencaSolicitada`, `alteracaoSolicitada` separado por `; `, `justificativaTecnica`, `memoriaCalculo`, `sinalizacoes` em JSON array string, `resultadoRetorno`, `valorAprovado`, `notaQuestionamento`, `precisaCorrecao`, `motivoDevolucao`, `archivedAt`).
7. **`FatoRelevanteUnidade`**: registros qualitativos/ocorrências da unidade (`descricao`, autor `userId`/`userName`/`userRole`).
8. **`AuditLog`**: trilha de auditoria de todas as mutações relevantes (`entityType`, `entityId`, `revisaoId`, `unidadeId`, `action`, `motivo`, `beforeJson`, `afterJson`, dados do usuário).
9. **`BackupSnapshot`**: snapshots JSON completos do banco (`filename` único, `reason`, `sizeBytes`, `payloadJson`, `createdById`). Mantém no máximo os **30 snapshots mais recentes** (`MAX_STORED_SNAPSHOTS = 30`).

> **Padrão de exclusão:** `Unidade`, `LinhaPdt`, `RevisaoPdt` e `ItemRevisaoPdt` utilizam **soft-delete** (`archivedAt` e, quando aplicável, `ativa = false`). Apenas `FatoRelevanteUnidade` e a limpeza de `BackupSnapshot` excedentes (> 30) executam `delete` físico.

---

## 6. Máquina de Estados da Revisão de PDT

```mermaid
stateDiagram-v2
    [*] --> EM_ELABORACAO: "POST /api/revisoes (ANALISTA / DIRETOR)"
    EM_ELABORACAO --> AGUARDANDO_RESPOSTA: "POST /enviar (>= 1 item ativo)"
    DEVOLVIDA_SETOR --> AGUARDANDO_RESPOSTA: "POST /enviar (grava dataRetornoCorrecao)"
    AGUARDANDO_RESPOSTA --> DEVOLVIDA_SETOR: "POST /devolver (ANALISTA, sem dataEnvioGcg)"
    AGUARDANDO_RESPOSTA --> EM_COMPARACAO: "POST /iniciar-comparacao (exige dataEnvioGcg)"
    EM_COMPARACAO --> DEVOLVIDA_SETOR: "POST /devolver (ANALISTA, sem dataEnvioGcg)"
    EM_COMPARACAO --> CONCLUIDA: "POST /concluir (0 itens AGUARDANDO + backup pre-conclusao)"
    CONCLUIDA --> [*]
```

### Detalhes Operacionais do Fluxo

- **Abertura (`EM_ELABORACAO`)**: ao criar uma revisão, o usuário escolhe o `contratoGestao` e as unidades participantes. Opcionalmente (`prepopularLinhas`), o sistema copia as `LinhaPdt` ativas como itens `LINHA_ATUAL` com `alteracaoSolicitada = "Manter"` e `valorVigente = valorAtual`.
- **Travamento (`AGUARDANDO_RESPOSTA`)**: exige ao menos 1 item ativo. Bloqueia edições diretas pelo setor.
- **Envio à GCG (`POST /enviar-gcg`)**: exclusivo `ANALISTA` ou `DIRETOR` em `AGUARDANDO_RESPOSTA`, grava `dataEnvioGcg`. **A partir desse marco, a revisão não pode mais ser devolvida ao setor.**
- **Correção Pós-Travamento (`POST /corrigir`)**: exclusivo `ANALISTA` enquanto `statusRevisao` for `AGUARDANDO_RESPOSTA` ou `EM_COMPARACAO`. Exige `motivo` (≥ 5 caracteres) e grava `AuditLog` (`POST_LOCK_CORRECTION`). Permite corrigir inclusive `custeio` e `descricao` do item.
- **Devolução ao Setor (`POST /devolver`)**: exclusivo `ANALISTA` enquanto não houver `dataEnvioGcg` e status em `AGUARDANDO_RESPOSTA` ou `EM_COMPARACAO`. Exige ao menos 1 item em `itensDevolucao` com motivo individual (≥ 3 caracteres), marca `precisaCorrecao = true` e `motivoDevolucao`, e grava `dataEnvioCorrecao`.
  - *Nota de visibilidade:* quando `REVISAO_CONTRATOS` consulta `GET /api/revisoes/[id]` em status `DEVOLVIDA_SETOR` e existem itens com `precisaCorrecao = true`, a API retorna apenas os itens sinalizados para correção.
- **Comparação (`EM_COMPARACAO`)**: após `POST /iniciar-comparacao` (que exige `dataEnvioGcg` preenchido), cada item recebe `resultadoRetorno` (`AGUARDANDO`, `APROVADO_INTEGRAL`, `APROVADO_PARCIAL`, `NEGADO`), `valorAprovado` e `notaQuestionamento`.
- **Conclusão (`POST /concluir`)**:
  1. Bloqueia se houver qualquer item em `AGUARDANDO`.
  2. Pré-valida todas as `LinhaPdt` referenciadas.
  3. Executa **backup obrigatório** (`createDatabaseBackup("pre-conclusao", user.id)`). Se o backup falhar, aborta com HTTP `500` sem alterar dados.
  4. Em transação (`prisma.$transaction`):
     - `LINHA_ATUAL` aprovado (`APROVADO_INTEGRAL` ou `APROVADO_PARCIAL`): grava snapshot em `HistoricoLinhaPdt` e arquiva a linha (se alteração contiver `Excluir`) ou atualiza `valorAtual`, `quantidade`, `valorUnitario`, `descricao` (`novaNomenclatura` se informada), `custeio`, `codigoLinha` e `area`.
     - `SUGESTAO_INCLUSAO` aprovado (e não exclusão): cria nova `LinhaPdt` na unidade e vincula `ItemRevisaoPdt.linhaPdtId`.
     - `NEGADO`: não altera a `LinhaPdt`.
     - Se `atualizarAditivoUnidades` e/ou `novaVigencia` informados: atualiza `aditivoAtual` / `vigenciaContratoGestao` das unidades participantes.
     - Marca `statusRevisao = "CONCLUIDA"` e registra `AuditLog` (`CONCLUDE_REVISION`).

---

## 7. Regras de Negócio e Cálculos Críticos

### Anualização Orçamentária
- Linhas com `custeio === "REGULAR"` representam valor **mensal** e são anualizadas multiplicando por `12` (`valorAtual * 12`).
- Linhas com `custeio === "INVESTIMENTO"` representam valor **único/pontual** e entram com fator `1`.
- Todos os cálculos monetários usam `roundCurrency()` (`src/lib/format.ts`) para arredondamento seguro em 2 casas decimais.

### Validações de Itens de Revisão (`src/types/domain.ts` e `src/app/api/revisoes/_helpers.ts`)
- **`valorVigente` imutável:** para `LINHA_ATUAL`, o backend sempre deriva `valorVigente` diretamente de `LinhaPdt.valorAtual` (`resolveImmutableLinhaAndVigente`); para `SUGESTAO_INCLUSAO`, é sempre `null`.
- **Alterações solicitadas:** múltiplas opções separadas por `; ` (`Alterar nomenclatura`, `Excluir`, `Incluir`, `Manter`, `Reajustar valor`, `Reduzir escopo`).
- **Campos condicionais obrigatórios (`validateConditionalItemRequirements`):**
  - `Alterar nomenclatura` → exige `novaNomenclatura` (≥ 2 caracteres).
  - `Reajustar valor`, `Incluir`, `Reduzir escopo` ou `Excluir` → exige `justificativaTecnica`.
  - `Reajustar valor`, `Incluir` ou `Reduzir escopo` → exige `memoriaCalculo`.
  - `SUGESTAO_INCLUSAO` → exige `quantidade > 0` e `valorUnitario >= 0`.
- **`valorProposto`:** se `quantidade` e `valorUnitario` forem informados, é calculado como `roundCurrency(quantidade * valorUnitario)`.
- **`computeEffectiveApprovedValue`:**
  - `NEGADO` → retorna `valorVigente` para `LINHA_ATUAL`, ou `0` para `SUGESTAO_INCLUSAO`.
  - `APROVADO_INTEGRAL` → retorna `0` se alteração for `Excluir`; senão `valorAprovado ?? valorProposto ?? valorVigente ?? 0`.
  - `APROVADO_PARCIAL` → retorna `valorAprovado` (ou `null` se não informado).

### Taxonomia de Serviços (`src/lib/service-taxonomy.ts`)
- Mapeia `LinhaPdt.descricao` para `{ categoriaObjeto, subcategoria }` com busca exata (normalizando espaços e maiúsculas) e busca sem acentos (`normalizeServiceKey`).
- As 7 subcategorias oficiais (`SERVICE_SUBCATEGORIAS`): `INFRAESTRUTURA`, `COMPUTADOR`, `SISTEMAS`, `IMPRESSÃO`, `OUTROS`, `SEGURANÇA`, `TELEFONIA`. Descrições não mapeadas caem em `{ categoriaObjeto: "OUTROS SERVIÇOS", subcategoria: "OUTROS" }`.

### Radar de Vigências (`src/lib/radar-acao.ts`)
Agrupa unidades ativas por `contratoGestao` (usando a menor `vigenciaContratoGestao` do contrato) e classifica em 4 faixas de dias restantes (`computeDaysRemaining` em UTC):
- `VENCIDOS`: `< 0` dias
- `ATE_90_DIAS`: `0` a `90` dias
- `ATE_12_MESES`: `91` a `365` dias
- `ACIMA_12_MESES`: `> 365` dias

### Monitoramento SLA (`src/lib/sla-revisao.ts`)
- **Tempo de Resposta GTIC (`computeTempoRespostaGtic`):**
  - **Ciclo 1:** dias UTC entre `dataCriacao` e `dataEnvio` (ou até hoje se `EM_ELABORACAO`).
  - **Ciclo 2:** dias UTC entre `dataEnvioCorrecao` e `dataRetornoCorrecao` (ou até hoje se `DEVOLVIDA_SETOR`).
  - **Total:** `ciclo1Dias + ciclo2Dias`.
- **Status de Envio SEI/GCG (`computeStatusEnvioSei`):**
  - Sem `dataEnvioGcg` → `PENDENTE` (sinaliza `pendenteEmAtraso = true` quando `hoje > prazoRespostaSei`).
  - Com `dataEnvioGcg` e sem `prazoRespostaSei` → `ENVIADO_SEM_PRAZO`.
  - Com `dataEnvioGcg <= prazoRespostaSei` → `ENVIADO_NO_PRAZO`.
  - Com `dataEnvioGcg > prazoRespostaSei` → `ENVIADO_EM_ATRASO`.

---

## 8. Catálogo de Rotas de API (`src/app/api/`)

> Todas as rotas (exceto `POST /api/auth/login`) exigem cookie `pdt_session` válido e usuário ativo no banco.

| Rota | Métodos | Permissão | Descrição / Efeitos |
| :--- | :--- | :--- | :--- |
| `/api/auth/login` | `POST` | Pública | Autentica e grava cookie `pdt_session` |
| `/api/auth/logout` | `POST` | Autenticado | Limpa cookie `pdt_session` |
| `/api/auth/me` | `GET` | Autenticado | Retorna dados da sessão atual |
| `/api/dashboard` | `GET` | Autenticado | KPIs do Painel Inicial, 6 revisões recentes, Radar e SLA |
| `/api/dashboard/gerencial` | `GET` | Autenticado | Indicadores anualizados filtráveis, Paretos, Governança e Matriz |
| `/api/unidades` | `GET`, `POST` | `GET`: Todos / `POST`: `ANALISTA`, `DIRETOR` | Lista/filtra unidades; cria unidade + `AuditLog` (`CREATE`) |
| `/api/unidades/[id]` | `GET`, `PATCH`, `DELETE` | `GET`: Todos / `PATCH`,`DELETE`: `ANALISTA`, `DIRETOR` | Detalhe completo; atualiza/arquiva unidade + `AuditLog` |
| `/api/unidades/[id]/linhas` | `POST` | `ANALISTA`, `DIRETOR` | Inclusão manual de `LinhaPdt` (exige `motivoInclusao`) + `AuditLog` |
| `/api/unidades/[id]/fatos-relevantes` | `GET`, `POST` | Autenticado | Lista ou cria `FatoRelevanteUnidade` + `AuditLog` |
| `/api/unidades/[id]/fatos-relevantes/[fatoId]` | `PATCH`, `DELETE` | Autor ou `ANALISTA` | Edita ou exclui fisicamente `FatoRelevanteUnidade` + `AuditLog` |
| `/api/linhas/[id]` | `PATCH`, `DELETE` | `PATCH`: Todos* / `DELETE`: `ANALISTA`, `DIRETOR` | Edita linha (*`REVISAO_CONTRATOS` só edita 5 campos contratuais) ou arquiva |
| `/api/revisoes` | `GET`, `POST` | `GET`: Todos* / `POST`: `ANALISTA`, `DIRETOR` | Lista (*`REVISAO_CONTRATOS` vê só abertas); cria revisão + pré-popula |
| `/api/revisoes/contratos` | `GET` | Autenticado | Agrega contratos de gestão, linhas, observações e fatos relevantes |
| `/api/revisoes/[id]` | `GET`, `PATCH`, `DELETE` | `PATCH`: `ANALISTA`/`DIRETOR` (aberta); `DELETE`: `EM_ELABORACAO` ou `ANALISTA` | Workspace da revisão, edita cabeçalho ou arquiva revisão |
| `/api/revisoes/[id]/itens` | `POST` | Autenticado (aberta) | Adiciona item à revisão + `AuditLog` |
| `/api/revisoes/[id]/itens/[itemId]` | `PATCH`, `DELETE` | Autenticado | Atualiza item (aberta), registra retorno (`EM_COMPARACAO`) ou arquiva |
| `/api/revisoes/[id]/enviar` | `POST` | Autenticado (aberta) | Envia/reenvia revisão para `AGUARDANDO_RESPOSTA` |
| `/api/revisoes/[id]/enviar-gcg` | `POST` | `ANALISTA`, `DIRETOR` | Registra `dataEnvioGcg` |
| `/api/revisoes/[id]/iniciar-comparacao` | `POST` | Autenticado | Move para `EM_COMPARACAO` (exige `dataEnvioGcg`) |
| `/api/revisoes/[id]/concluir` | `POST` | Autenticado (`EM_COMPARACAO`) | Gera backup `pre-conclusao`, atualiza PDT/histórico em transação e conclui |
| `/api/revisoes/[id]/corrigir` | `POST` | `ANALISTA` (não concluída) | Correção pós-travamento com motivo obrigatório + `AuditLog` |
| `/api/revisoes/[id]/devolver` | `POST` | `ANALISTA` (sem `dataEnvioGcg`) | Devolve revisão com motivos por item para `DEVOLVIDA_SETOR` |
| `/api/users` | `GET`, `POST` | `ANALISTA` | Lista usuários ou cria conta + `AuditLog` |
| `/api/users/[id]` | `PATCH` | `ANALISTA` | Atualiza conta (impede desativar a própria conta) + `AuditLog` |
| `/api/backup` | `GET`, `POST` | `ANALISTA` | Lista snapshots JSON ou gera backup manual (`BackupSnapshot`) |
| `/api/backup/download` | `GET` | `ANALISTA` | Faz download de snapshot `?file=...` (`SAFE_BACKUP_FILENAME_RE`) |
| `/api/backup/export-csv` | `GET` | `ANALISTA` | Exporta Plano Vigente em CSV UTF-8 com BOM (`;` separador) |

---

## 9. Exportações e Relatórios

1. **PDF da Revisão (`src/lib/pdf-revisao.ts`):** gerado inteiramente no navegador via `jsPDF` + `jspdf-autotable`. Suporta:
   - Relatório completo ou filtrado para uma única unidade (`unidadeFiltroId`).
   - Relatório dedicado de itens **Parciais / Negados** (`PDF Parcial / Negado`) disponível em `EM_COMPARACAO` e `CONCLUIDA`.
2. **Backup JSON (`src/lib/backup.ts`):** exporta `schemaVersion: 2` com todas as tabelas (`users` sem `passwordHash`, `unidades`, `linhas`, `historicos`, `revisoes`, `itensRevisao`, `fatosRelevantes`, `auditLogs`), salvo na tabela `BackupSnapshot` (máximo de 30 snapshots).
3. **Exportação CSV (`GET /api/backup/export-csv`):** gera arquivo `plano-trabalho-pdt-vigente.csv` compatível com Excel em português (UTF-8 com BOM `\uFEFF`, separador `;`).

---

## 10. Pontos de Atenção para Manutenção

- **Consistência entre Edge e Node:** `src/middleware.ts` duplica intencionalmente a leitura de `JWT_SECRET` e validação `jose` sem importar módulos Node (`bcryptjs`, `prisma`). Qualquer alteração no formato das claims do JWT em `src/lib/auth.ts` deve ser espelhada em `src/middleware.ts`.
- **Datas sem deslocamento de fuso (`parseDateBR`):** datas de calendário (`DD/MM/AAAA` ou `YYYY-MM-DD`) são convertidas para `UTC 12:00:00Z` em `src/lib/format.ts` e formatadas em UTC por `formatDateBR`, evitando recuo de 1 dia em fuso `America/Sao_Paulo`.
- **Arquivo `prisma/dev.db`:** é um artefato legado de uma fase anterior em SQLite; o `prisma/schema.prisma` ativo aponta exclusivamente para `postgresql`.
- **Alterações de schema:** após modificar `prisma/schema.prisma`, execute `npm run db:generate` e `npm run db:push` (usando `DIRECT_URL`) e atualize os schemas Zod em `src/types/domain.ts` e a rotina de backup em `src/lib/backup.ts` se novas tabelas forem adicionadas.
