<p align="center">
  <img src="public/img/volkodav-logo.jpg" alt="VOLKODAV Logo" width="220">
</p>

<h1 align="center">VOLKODAV — Catálogo de Facas Artesanais e Importadas</h1>

<p align="center">
  Catálogo digital de cutelaria com identidade própria, fichas técnicas completas, carrinho local com solicitação via WhatsApp e painel administrativo protegido.
</p>

<p align="center">
  <strong>QUALIDADE &nbsp;◆&nbsp; TRADIÇÃO &nbsp;◆&nbsp; DURABILIDADE</strong>
</p>

---

## Visual do projeto

<p align="center">
  <img src="docs/reference/volkodav-design-ref.jpg" alt="Referência visual VOLKODAV" width="100%">
</p>

A interface adota estética **obsidian / prata envelhecida / carmesim**, combinando linhas arquitetônicas finas (`1px`), tipografia condensada de alto impacto (`Barlow Condensed`) e ornamentos geométricos discretos inspirados no brasão **VOLKODAV**.

---

## Qual é o intuito do sistema?

O **VOLKODAV** não é um e-commerce tradicional cheio de etapas e checkouts complexos — ele foi projetado como uma **vitrine/catálogo de cutelaria de curadoria**, ideal para quem trabalha com **facas artesanais, sob consulta e importadas**:

- **Apresentação fiel de cada peça:** galeria em alta resolução, tipo de aço, acabamento, geometria da lâmina, origem e especificações técnicas organizadas.
- **Consulta rápida e sem atrito:** visitantes navegam livremente, buscam por nome ou código da lâmina, filtram por categoria e montam sua seleção no carrinho salvo localmente no navegador (`localStorage`).
- **Fechamento consultivo no WhatsApp:** como peças de cutelaria frequentemente exigem confirmação de disponibilidade, frete ou personalização (acabamento, empunhadura, bainha, orientação), o pedido é enviado como mensagem pronta direto para o WhatsApp da loja — protegido contra bots via **Cloudflare Turnstile**.
- **Gestão independente pelo dono da marca:** um CMS próprio em `/admin/` permite cadastrar, editar, destacar e excluir facas e categorias com upload seguro de imagens direto para o Supabase Storage.

---

## Como o sistema funciona

### Arquitetura

```mermaid
flowchart LR
    U[Visitante / Navegador] --> V[Express / Vercel]
    A[Administrador] --> V

    subgraph Frontend ["Frontend Estático (public/)"]
        P1["Home / Catálogo / Ficha"]
        P2["Busca & Carrinho (localStorage)"]
        P3["Painel Admin (/admin/)"]
    end

    V --> Frontend
    V --> API["API REST (/api)"]

    API -->|"Leitura pública (anon + RLS)"| SB[(Supabase Postgres)]
    API -->|"Escrita e Auth (service role)"| SB
    API -->|"Upload validado (magic bytes)"| ST[(Supabase Storage: media)]
    API -->|"Validação anti-bot"| CF[Cloudflare Turnstile]
    P2 -->|"Mensagem pronta"| WA[WhatsApp da Loja]
```

### Fluxo do visitante

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Site VOLKODAV
    participant API as Backend (/api)
    participant CF as Cloudflare Turnstile
    participant WA as WhatsApp

    C->>S: Navega no catálogo e filtra por categoria/aço
    S->>API: GET /api/items (com cache e paginação/busca)
    API-->>S: Lista de peças e especificações
    C->>S: Seleciona opções (ex.: acabamento, orientação) e adiciona ao carrinho
    Note over C,S: Carrinho salvo localmente em localStorage
    C->>S: Clica em "Solicitar pelo WhatsApp"
    S->>CF: Exibe verificação anti-bot
    CF-->>S: Token validado
    S->>API: POST /api/access/verify
    API-->>S: Verificação aprovada
    S->>WA: Abre WhatsApp com lista de peças, opções e subtotal
```

---

## Páginas do sistema

| Rota | Acesso | Função |
| --- | --- | --- |
| `/` | Público | Página inicial com hero VOLKODAV, números do acervo, linhas e destaques |
| `/catalog.html` | Público | Catálogo completo com busca, filtro por categoria e ordenação |
| `/item.html?id=...` | Público | Ficha técnica da lâmina, galeria Swiper, opções de compra e botão de carrinho |
| `/privacy.html` | Público | Política de privacidade (LGPD) explicando cookies, `localStorage` e terceiros |
| `/admin/login.html` | Restrito | Login administrativo via Supabase Auth |
| `/admin/` | Admin | Visão geral com contadores do catálogo e trilha de auditoria (`audit_log`) |
| `/admin/manage.html` | Admin | CMS completo para criar, editar e excluir peças e categorias, com upload de imagens |

---

## Segurança adotada

- **Row Level Security (RLS) no Supabase:** leitura pública apenas em `items` e `categories`; `admins` e `audit_log` são inacessíveis publicamente.
- **Cookies de sessão protegidos:** `sb_at` emitido com `HttpOnly`, `SameSite=Strict` e `Secure` em produção.
- **Proteção CSRF:** double-submit cookie (`csrf` + header `x-csrf-token`) validado com `crypto.timingSafeEqual`.
- **Content Security Policy (Helmet):** restringe origens de scripts, estilos, fontes e imagens. Sem `onerror` ou handlers inline.
- **Upload seguro de imagens:** aceita somente JPG, PNG, WebP e AVIF até 8 MB, conferindo a **assinatura binária (magic bytes)** do arquivo (SVG é bloqueado para impedir scripts ativos), com nomes aleatórios e limpeza automática de arquivos órfãos ao editar/excluir registros.
- **Rate limiting atrás do Cloudflare:** usa `cf-connecting-ip` para evitar bloqueios em massa no IP de borda (`login`, `upload`, `access/verify` e `/api`).
- **Auditoria:** todas as criações, edições, exclusões e uploads feitos no painel são gravados em `audit_log`.

---

## Estrutura do projeto

```text
├── server.js                    # Entrypoint Express (compatível com Vercel e local)
├── server/
│   ├── index.js                 # Reexportação da instância Express
│   ├── access-gate.js           # Emissão/validação de passe Turnstile (dt_access)
│   ├── middleware.js            # CSRF, requireAdmin e registro em audit_log
│   ├── lib/
│   │   ├── image.js             # Validação de assinatura binária (JPG/PNG/WebP/AVIF)
│   │   ├── supabase.js          # Clientes Supabase (anon e service role)
│   │   └── validate.js          # Sanitização e validação estrita de itens e categorias
│   └── routes/
│       ├── public.js            # GET /categories, /items (busca/filtro/paginação), /items/:id
│       ├── auth.js              # Login, logout e /me com rate limit
│       └── admin.js             # CRUD protegido, upload de mídia e limpeza de órfãos
├── db/
│   ├── schema.sql               # Tabelas e políticas RLS
│   ├── storage.sql              # Criação do bucket público "media"
│   └── migrations/
│       └── 002_cart_and_options.sql
├── public/
│   ├── img/volkodav-logo.jpg    # Brasão oficial VOLKODAV
│   ├── css/volkodav.css         # Tema visual oficial (obsidian / prata / carmesim)
│   ├── js/                      # Módulos frontend (home, catalog, item, cart, admin)
│   ├── admin/                   # Telas do painel administrativo
│   └── *.html                   # Páginas públicas
├── docs/reference/              # Referências visuais e mockup VOLKODAV
└── test/                        # Testes unitários (Node Test Runner)
```

---

## Como rodar localmente

1. Instale **Node.js 20+** e execute:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env` e preencha:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(mantenha somente no servidor)*
3. No **SQL Editor do Supabase**, execute:
   - `db/schema.sql` (estrutura completa e RLS)
   - `db/storage.sql` (bucket público `media`, sem escrita pública)
   - Em projetos já existentes, execute também `db/migrations/002_cart_and_options.sql`.
4. Crie o usuário administrador em **Supabase Auth > Users** e insira o UUID na tabela `admins`:
   ```sql
   insert into admins(user_id) values ('UUID-DO-USUARIO');
   ```
5. Inicie o servidor:
   ```bash
   npm run dev
   ```
   - Site público: `http://localhost:3000`
   - Painel administrativo: `http://localhost:3000/admin/login.html`

---

## Verificação Cloudflare Turnstile (WhatsApp)

O catálogo continua totalmente aberto para navegação. A verificação Turnstile aparece apenas ao clicar em **Solicitar pelo WhatsApp** no carrinho.

1. Crie um widget Turnstile (**Managed**) no painel Cloudflare para seu domínio.
2. Configure no `.env`:
   - `CF_TURNSTILE_SITE_KEY`
   - `CF_TURNSTILE_SECRET`
   - `ACCESS_GATE_SECRET` *(string aleatória longa e exclusiva)*
3. Reinicie o servidor (em ambiente local, sem essas chaves, o site funciona normalmente e apenas a etapa de verificação do WhatsApp fica desabilitada).

---

## Testes e checagens

```bash
npm test
```

Executa os testes unitários nativos do Node (`node --test`):
- `test/image.test.js` — validação de assinatura binária de imagens e rejeição de SVG/inválidos.
- `test/security.test.js` — geração, verificação e proteção contra adulteração do passe `dt_access`.
- `test/validate.test.js` — sanitização e rejeição estrita de preços, URLs e UUIDs inválidos.

Para recompilar o Tailwind após alterar classes utilitárias:
```bash
npm run build:css
```

---

## Deploy na Vercel

- `server.js` exporta a aplicação Express e `vercel.json` define `"framework": "express"`.
- Mantenha o **Root Directory** na raiz do projeto, com **Build Command** e **Output Directory** vazios.
- Não crie função catch-all separada em `api/`.
- Configure todas as variáveis de ambiente (`SUPABASE_*`, `CF_TURNSTILE_*`, `ACCESS_GATE_SECRET`, `NODE_ENV=production`) no painel da Vercel e realize um novo deploy.
