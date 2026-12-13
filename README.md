# Workspace Contábil

Monorepo pnpm com cinco apps Next.js 16 e os pacotes compartilhados entre eles.

```
apps/
  landing/              site público                     → http://localhost:3000
  accounting/           escritório contábil (TAX)        → http://localhost:3001
  admin/                gestão interna (Eredità ONE)     → http://localhost:3002
  consultant/           rede comercial (Eredità Partner) → http://localhost:3003
  client/               portal do cliente (Private)      → http://localhost:3004
packages/
  auth/                 ponte com a api-backend (login, sessão, proxy)
  i18n/                 idiomas, proxy de idioma, carregador de dicionários
  ui/                   componentes compartilhados (painel, login, marca, 404, campos, snackbar)
  validation/           regras de formulário: documentos, países, schemas Zod (sem React)
  typescript-config/    tsconfig base (base.json, nextjs.json)
  eslint-config/        ESLint compartilhado (next, library)
```

## Comandos (na raiz)

Use sempre **pnpm** (não npm/yarn).

```bash
pnpm install
pnpm dev               # os dois apps em paralelo
pnpm dev:landing       # só a landing (porta 3000)
pnpm dev:accounting     # só o accounting (porta 3001)
pnpm build             # build de todos os apps
pnpm lint              # lint de apps e pacotes
pnpm typecheck         # checagem de tipos de apps e pacotes
pnpm test              # testes dos pacotes que têm (hoje, @repo/validation, com Vitest)
```

Em produção, `next start` usa a porta da variável `PORT` (padrão 3000).

## Dependências

As versões de `next`, `react`, `typescript`, `tailwindcss`, `eslint` etc. ficam **só** no
`catalog` do `pnpm-workspace.yaml`. Nos `package.json`, use `"catalog:"`; para pacotes
internos, `"workspace:*"`. Para atualizar o Next, mude a versão no catálogo e rode `pnpm install`.

## Idiomas (i18n)

Idiomas: italiano (`it`, **oficial e padrão**), português (`pt`), espanhol (`es`) e inglês (`en`).

- Toda rota tem o idioma na URL: `/it/...`, `/pt/...`. Quem acessa uma URL sem idioma
  é redirecionado (`src/proxy.ts` de cada app) para o idioma salvo no cookie ou, na
  falta dele, para o italiano. O idioma do navegador não é considerado.
- O cookie só é gravado quando o usuário escolhe um idioma no seletor. Cada app tem o
  seu cookie (`landing-locale`, `accounting-locale`); entre os apps, o idioma vai na URL.
- A lista de idiomas e o padrão ficam em `packages/i18n/src/config.ts`. Adicionar um
  idioma: inclua-o ali, crie o `<idioma>.json` em cada app e acrescente-o em
  `packages/i18n/src/messages.ts`; o TypeScript aponta o que faltar.

### Textos

- **Do app**: `apps/<app>/src/i18n/dictionaries/<idioma>.json`. O `it.json` é a referência:
  se faltar uma chave em outro idioma, o typecheck/build falha.
- **Dos componentes compartilhados** (seletor de idioma, página 404): `packages/i18n/src/messages.ts`.

Em Server Components:

```tsx
import { getDictionary, getLocale } from "@/i18n/get-dictionary";

const dict = await getDictionary();
```

Client Components não leem o dicionário: recebem os textos por props (veja
`apps/accounting/src/app/[lang]/login/_components/login-form.tsx`).

### Página 404

URLs inexistentes dentro de um idioma (`/it/xyz`) caem em `[lang]/[...rest]` e mostram a
página 404 traduzida (`[lang]/not-found.tsx`). A resposta sai com status 404 e `noindex`,
mas, por causa do Cache Components, o conteúdo é montado no navegador (o HTML do servidor
vem sem ele).

## Painel padrão (`@repo/ui/dashboard`)

Toda área logada usa o mesmo painel (barra lateral verde com o workspace, menu
em grupos, ajuda; cabeçalho com trilha, busca, notificações e conta; rodapé). Cada app só
passa a sua configuração:

- **Menu:** `apps/<app>/src/menu.ts` declara grupos e itens (`id`, `path`, ícone do
  `lucide-react`). Os textos ficam no dicionário do app, em `menu.groups` e `menu.items`
  (o TypeScript acusa id sem texto). `getMenu()` monta o menu de quem está logado; no admin
  ele esconde as seções de acesso sem permissão (`include`).
- **Moldura:** `apps/<app>/src/app/[lang]/(app)/layout.tsx` usa o `DashboardFrame` com a
  marca, a área (início da trilha), a página de ajuda e as funções que leem a sessão
  (`getMenu`, `getAccount`, `getWorkspace`). Elas rodam dentro de `<Suspense>`: a moldura sai
  estática e só essas partes esperam a API.
- **Módulos sem tela:** item com `soon: true` abre a página "em construção"
  (`(app)/[module]/page.tsx`), com a descrição de `modules.<id>` no dicionário. Quando o
  módulo ganhar tela, crie a pasta dele (ex.: `(app)/clients/`), que tem prioridade sobre
  `[module]`, e tire o `soon`.
- **Páginas:** `@repo/ui/dashboard/blocks` (cabeçalho da página, aviso, indicador principal,
  métricas, seção em card, "em construção") e `@repo/ui/dashboard/styles` (botões, tabela,
  campos).
- **Workspace:** leva aos outros apps da equipe a que a pessoa tem acesso.
  O endereço de cada um vem de `APP_URL_ADMIN`, `APP_URL_CONSULTANT` e `APP_URL_ACCOUNTING`
  (em desenvolvimento, as portas locais; em produção, app sem variável não aparece).
- **Preferências:** `preferencesHref` põe "Preferências" no menu da conta (e na trilha e na
  busca). A página `(app)/preferences` de cada app usa o `PreferencesView`
  (`@repo/ui/preferences`): os próprios dados e a troca da senha, pela Server Action
  `changePasswordAction` (`src/auth-actions.ts`, que chama `changeOwnPassword` do
  `@repo/auth`). A sessão atual continua aberta; as outras são encerradas.
- **Visual:** `packages/ui/src/dashboard/dashboard.css` (importado no `globals.css` de cada
  app) define o tema claro, o dourado (`gold-*`) e as cores de superfície e texto
  (`canvas`, `line`, `ink-*`). O app define só a sua paleta `brand-*`. O `dark:` só vale
  com a classe `.dark`, que ainda não é usada.

- **Snackbar:** o `DashboardFrame` já traz o `<Toaster>` (Sonner), então vale para todos os
  apps logados e sobrevive à troca de página. Num Client Component,
  `import { toast } from "@repo/ui/toaster"`. Para uma mensagem que atravesse um
  `redirect()` (ex.: "Cliente cadastrado" ao abrir a ficha), a Server Action chama
  `setFlash(mensagem)` de `@repo/ui/flash`: um cookie de poucos segundos, lido e apagado
  pela página seguinte. Regra: sucesso no snackbar; erro de campo embaixo do campo; erro
  geral no snackbar e no formulário.
- **Carregando:** esqueletos no formato da tela em `@repo/ui/dashboard/skeletons`
  (`TableSkeleton`, `SheetSkeleton`, `FormSkeleton`), como fallback do `<Suspense>`. Botão
  de envio: `PendingButton` (`@repo/ui/form`), com ícone girando e `aria-busy`.

## Formulários e validação

- **`@repo/validation`** (sem React, testado com Vitest): CPF, CNPJ (inclusive o
  alfanumérico de 2026), passaporte e código postal por país, com a **mesma regra e os
  mesmos casos de teste** da api-backend; o catálogo de documentos espelhado; a lista de
  países ISO 3166-1 que a API aceita (`countryOptions(locale)`, nomes por
  `Intl.DisplayNames`, Brasil, Itália e Portugal no topo); os schemas Zod do cadastro de
  clientes; e as regras do repositório de arquivos (`attachments`: tipos e grupos, só PDF,
  JPG e PNG até 10 MB, até 10 arquivos por envio e 30 por documento). As mensagens de erro são **códigos** com os mesmos nomes de regra da API
  (`required`, `isCpf`, `postalCode`…): a tela traduz o código, venha do navegador ou da API.
- **Formulários com Conform** (`@conform-to/react` + `@conform-to/zod/v4`): o mesmo schema
  valida no navegador e na Server Action. No `onSubmit`, o envio é despachado à mão com
  `startTransition` (o React 19 limparia os campos depois de um erro); sem JavaScript, o
  `action` faz o envio comum. Os erros de validação da API voltam por campo
  (`documents.0.number` vira `documents[0].number`, `formFieldName`).
- **Campos** (`@repo/ui/form`): `Field` (rótulo, erro embaixo com o id que o Conform usa),
  `MaskedInput` (react-imask: CPF, CNPJ alfanumérico, CEP, CAP), `PhoneField`
  (react-phone-number-input: DDI com bandeira, valor E.164 num campo oculto; bandeiras do
  próprio pacote), `CountrySelect` (Base UI Combobox com busca) e `SelectField` (Base UI
  Select; com `groups`, opções agrupadas sob um título). Modais: `ModalDialog` (`@repo/ui/dialog`, `<dialog>` nativo); os popups dos
  campos dentro dele se abrem no próprio diálogo (senão ficariam atrás).

## Cadastro de clientes (admin)

`apps/admin/src/app/[lang]/(app)/clients/`, sobre a API `/admin/clients`:

- **Lista** (`/clients`): busca sem acento (também pelo número do cliente), filtros por
  situação (padrão: só ativos; `?status=INACTIVE|ALL`), consultor, interesse, tipo e país,
  ordem por nome ou mais recentes e paginação feitas pela API, com o estado no endereço
  (o "voltar" funciona). Mostra número, situação e consultor.
- **Carteira** (cabeçalho da ficha): inativar (com confirmação), reativar e trocar o
  consultor, só com `admin.clients.portfolio.manage` (`canManagePortfolio`). Dados
  comerciais (início, interesses, origem, observações) ficam num cartão da aba Dados,
  editável com `admin.clients.edit`.
- **Novo cliente** (`/clients/new`): primeiro busca a pessoa entre as já cadastradas
  (`/candidates`): quem já é cliente leva à ficha; quem não é pode ser registrado como
  cliente (`/link`, com dados comerciais). Sem achar, escolhe pessoa física ou jurídica e preenche uma tela
  com todas as seções (documentos, endereços e nacionalidades em listas). Avisos: documento
  de pessoa já cadastrada (vincular ou trocar o documento) e possível cadastro repetido pelo
  nome (cadastrar mesmo assim). `CLIENT_ALREADY_EXISTS` mostra número e situação, o link da
  ficha e, se inativo, "Reativar".
- **Ficha** (`/clients/[id]`), com abas. O cabeçalho (nome, documento principal, contatos)
  e a barra de abas ficam no `layout.tsx`; a ficha é buscada uma vez por requisição
  (`client-data.ts`, `cache()` do React). Cada aba é uma rota:
  - **Dados** (`/clients/[id]`): cartões por seção, cada um com o seu "Editar" (salva só
    aquela parte), inclusive os documentos de identificação (CPF, codice fiscale,
    passaporte…) e os endereços (adicionar, editar, remover, tornar principal);
  - **Documentos** (`/documents`): o repositório de arquivos pessoais. Cada documento tem
    tipo (lista agrupada), nome e um ou mais arquivos (ex.: as páginas de um histórico
    escolar). Ver (imagem no painel, com anterior/próxima; PDF numa nova aba), baixar,
    enviar, acrescentar arquivos, editar tipo e nome e remover. **O arquivo não passa pelo
    servidor do painel** (limite de corpo da Vercel): a Server Action pede as URLs
    assinadas, o navegador faz o PUT direto ao armazenamento (XHR, com progresso, sem
    `Content-Type`) e outra Server Action registra; os links de leitura (~1 min) são pedidos
    no clique. O armazenamento precisa liberar o CORS do painel para o PUT;
  - **Relações** (`/relationships`): pais, filhos, cônjuge (com uniões anteriores), tutela e
    representação, agrupadas pelo vínculo visto do lado do cliente. Cada linha mostra a pessoa,
    os dados do vínculo e, se ela também é cliente, o número, a situação e o link da ficha; o
    nome abre `/relationships/[relationshipId]`, a página da pessoa vinculada: cabeçalho (vínculo,
    número fiscal principal e, se ela é cliente, número, situação e link da ficha), os mesmos cartões
    de dados da aba Dados (sem os dados comerciais; gravar exige ver + editar clientes +
    `relationships.view`, não o `.manage`) e a seção Documentos (as permissões de documentos da aba
    Documentos, mais `relationships.view`). Componentes e Server Actions de dados e documentos são os
    do cliente, parametrizados por `PartySubject` (`{ clientId, relationshipId? }`: sem
    `relationshipId`, rotas `/:id/...`; com ele, `/:id/relationships/:relationshipId/party/...`).
    Relação removida: aviso `PARTY_RELATIONSHIP_NOT_FOUND` com o link de volta às Relações. Adicionar (pessoa já cadastrada pela busca ou pessoa nova, com os
    avisos de número fiscal e de mesmo nome), editar os dados e remover. Permissões: ver
    `admin.clients.relationships.view`; criar `.manage` + `admin.clients.edit`; alterar e
    remover `.manage`. Regras e códigos de erro em `@repo/validation/relationships`;
    `PARTY_RELATIONSHIP_LIMIT` tem um texto por `details.reason` (`parents`, `currentUnion`);
  - **Imóveis, Serviços, Fiscal, Jornada**: cartão "em desenvolvimento" (rota `[tab]`).
    Quando o módulo vier, crie a pasta da aba e tire o `upcoming` em `[id]/tabs.ts`;
  - **Auditoria** (`/audit`), a última aba: quem mudou o quê e quando no cliente, em três
    colunas (evento, autor, data), com busca (na API: valores gravados, nomes de arquivo e
    quem fez, sem acento), filtro por tipo de evento e paginação no endereço.
    Não confundir com a "Linha do tempo" (interações e atividades com o cliente).
- **Permissões:** ver `admin.clients.view`; gravar + `admin.clients.edit`; sem
  `admin.clients.sensitive.view`, CPF, passaporte, estado civil e regime aparecem como
  "Restrito" e não podem ser alterados (a API mascara e recusa). A aba Auditoria exige
  `admin.clients.audit.view` e a aba Documentos, `admin.documents.view` (sem elas, a aba
  nem aparece); enviar e editar documentos, `admin.documents.attach`; remover,
  `admin.documents.remove`.

## Componentes compartilhados e Tailwind

O Tailwind de cada app só gera classes dos arquivos que ele varre. Por isso o `globals.css`
de cada app tem `@source "../../../../packages/ui/src";`. Um app novo que use `@repo/ui`
precisa da mesma linha.

## Next.js 16

Esta versão do Next tem APIs novas (`proxy.ts`, `next/root-params`, Cache Components).
Antes de escrever código, consulte a documentação que vem no pacote:
`node_modules/next/dist/docs/` (veja o `AGENTS.md` de cada app).
