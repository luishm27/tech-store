# Deploy — Tech Store (Cloudflare Pages + Render)

Estrutura do deploy funcional da **Tech Store**, publicada de graça: o **frontend** (React + Vite) no **Cloudflare Pages** e o **backend** (Node.js + Express) no **Render**, acessível por qualquer navegador.

> Repositório: <https://github.com/luishm27/tech-store>

> ⚠️ **Aviso importante sobre os dados:** o plano gratuito do Render usa disco efêmero. **O banco volta vazio a cada redeploy, reinício ou hibernação, e as vendas ou cadastros feitos pelo site somem.** Para que a loja nunca abra sem produtos, o backend recria automaticamente 4 produtos de demonstração sempre que o banco está vazio. Veja os detalhes na [seção 8](#8-persistência-de-dados-e-limitações-do-plano-gratuito).

---

## Sumário

1. [Visão geral da arquitetura](#1-visão-geral-da-arquitetura)
2. [Estrutura do repositório](#2-estrutura-do-repositório)
3. [Como o projeto está preparado para o deploy](#3-como-o-projeto-está-preparado-para-o-deploy)
4. [Pontos de atenção](#4-pontos-de-atenção)
5. [Passo a passo do deploy](#5-passo-a-passo-do-deploy)
6. [Variáveis de ambiente](#6-variáveis-de-ambiente)
7. [Teste final (checklist)](#7-teste-final-checklist)
8. [Persistência de dados e limitações do plano gratuito](#8-persistência-de-dados-e-limitações-do-plano-gratuito)
9. [Solução de problemas](#9-solução-de-problemas)
10. [Como atualizar o site e rodar localmente](#10-como-atualizar-o-site-e-rodar-localmente)
11. [Referências](#11-referências)

---

## 1. Visão geral da arquitetura

```
┌──────────────────┐        HTTPS        ┌───────────────────────────┐
│    Navegador     │ ──────────────────► │   Cloudflare Pages        │
│   (usuário)      │ ◄────────────────── │   Frontend estático       │
└────────┬─────────┘   HTML / JS / CSS   │   (React + Vite → dist/)  │
         │                                └───────────────────────────┘
         │  fetch() para VITE_API_URL
         │  (JSON, HTTPS)
         ▼
┌───────────────────────────┐   HTTPS    ┌──────────────────────────┐
│   Render — Web Service    │ ─────────► │  BrasilAPI (consulta de  │
│   API Node.js + Express   │            │  CNPJ, só no painel      │
│   Banco SQLite (sql.js)   │            │  administrativo)         │
│   arquivo tech_store.db   │            └──────────────────────────┘
└───────────────────────────┘
```

| Camada | Serviço | O que publica | Endereço final |
|---|---|---|---|
| Frontend | Cloudflare Pages | Pasta `dist/` gerada pelo `vite build` | `https://<projeto>.pages.dev` |
| Backend | Render (Web Service, plano Free) | API Express da pasta `backend/` | `https://<servico>.onrender.com` |
| Banco | Arquivo SQLite dentro do backend | `backend/tech_store.db` (criado no 1º start) | — |

**Fluxo de uma visita:** o usuário abre o site no Cloudflare Pages → o JavaScript do navegador chama a API no Render (`/api/produtos`, `/api/vendas`, `/api/auth/login`...) → a API lê e grava no SQLite e responde em JSON. Frontend e backend são **independentes**: só se conectam pela variável `VITE_API_URL`.

---

## 2. Estrutura do repositório

```
tech-store/
├── deploy.md               ← este documento
├── index.html              ← entrada do Vite
├── package.json            ← dependências e scripts do FRONTEND
├── vite.config.js
├── public/                 ← favicon e ícones
├── src/
│   ├── main.jsx
│   ├── App.jsx             ← loja (lista de produtos, carrinho, checkout)
│   ├── Login.jsx           ← login do administrador
│   └── Admin.jsx           ← painel administrativo
└── backend/
    ├── package.json        ← dependências e scripts do BACKEND (npm start)
    └── src/
        ├── server.js       ← inicia o Express (porta, CORS, rotas)
        ├── config/db.js    ← cria/carrega o banco SQLite (sql.js) e o seed
        ├── middleware/auth.js   ← token assinado (HMAC) do admin
        └── routes/         ← auth, produtos, estoque, vendas, empresas, orcamentos
```

O repositório contém **dois projetos Node.js em um só repo**, e cada serviço trabalha em uma pasta diferente:

| Serviço | Root Directory | Build | Start / Saída |
|---|---|---|---|
| Render (backend) | `backend` | `npm install` | `npm start` |
| Cloudflare Pages (frontend) | *(raiz do repo)* | `npm run build` | pasta `dist` |

---

## 3. Como o projeto está preparado para o deploy

O código já vem configurado para funcionar nos dois ambientes (local e publicado):

| Item | Arquivo | Funcionamento |
|---|---|---|
| **URL da API configurável** | `src/App.jsx`, `src/Login.jsx`, `src/Admin.jsx` | `const API = import.meta.env.VITE_API_URL \|\| 'http://localhost:3001'`. No deploy, `VITE_API_URL` aponta para o Render; localmente, sem a variável, usa `localhost:3001`. |
| **Porta dinâmica** | `backend/src/server.js` | `const PORT = process.env.PORT \|\| 3001`. O Render informa a porta pela variável `PORT`; localmente continua na 3001. |
| **Produtos de demonstração (seed)** | `backend/src/config/db.js` | Se a tabela `produtos` estiver vazia na inicialização, o backend insere 4 produtos (Notebook, Smartphone, Fone e Mouse). Com produtos já existentes, nada é inserido. |
| **Banco fora do Git** | `.gitignore` | `backend/tech_store.db` é ignorado, evitando enviar o banco local (e vendas de teste) ao GitHub. |
| **Segredos fora do Git** | `.gitignore` | `backend/.env` é ignorado; no deploy as credenciais ficam só no painel do Render. |
| **CORS aberto** | `backend/src/server.js` | `cors()` aceita qualquer origem. O token do admin vai no header `Authorization` (sem cookies), então o frontend no Pages consegue chamar a API no Render. |
| **Sem roteador no frontend** | `src/` | A navegação é por estado do React (sem React Router), então o Pages não precisa de `_redirects`. |

---

## 4. Pontos de atenção

| Ponto | Detalhe |
|---|---|
| **Variáveis obrigatórias no Render** | `ADMIN_USER`, `ADMIN_PASSWORD` e `JWT_SECRET` precisam estar cadastradas. Sem elas o backend encerra ao iniciar com a mensagem `Configure ADMIN_USER, ADMIN_PASSWORD e JWT_SECRET no arquivo .env.` |
| **`VITE_API_URL` é lida no build** | Mudar o valor depois não altera o site já publicado; é preciso um novo deploy no Cloudflare Pages. |
| **Sempre `https://` e sem barra final** | O Pages é HTTPS; uma URL de API com `http://` é bloqueada pelo navegador (*mixed content*), e uma barra no final pode gerar URLs com `//api/...`. |
| **Variáveis por ambiente no Cloudflare** | Produção e Preview têm variáveis separadas. Se usar branches de preview, cadastre `VITE_API_URL` nos dois. |
| **Versão do Node** | O Vite 8 exige Node `^20.19` ou `>=22.12`. O build do Pages usa Node 22.23 por padrão; no Render a versão é fixada com `NODE_VERSION=22`. |
| **Hibernação do backend** | Após 15 min sem tráfego o Render coloca o serviço para dormir; o primeiro acesso leva cerca de 1 minuto e, nesse intervalo, a loja pode exibir "Não foi possível conectar à loja". |
| **Dados efêmeros** | O banco volta vazio a cada reinício; vendas e cadastros feitos pelo site somem (veja a [seção 8](#8-persistência-de-dados-e-limitações-do-plano-gratuito)). |
| **Consulta de CNPJ** | Usa a BrasilAPI; se ela estiver fora do ar, só essa função falha (erro 502 tratado pelo backend). |

---

## 5. Passo a passo do deploy

**Ordem:** primeiro o backend (para obter a URL da API), depois o frontend. O código já deve estar no GitHub (`git add .`, `git commit`, `git push`).

### 5.1 Backend no Render

1. Crie conta em <https://render.com> (pode entrar com o GitHub).
2. No painel: **New +** → **Web Service**.
3. Conecte o GitHub e escolha o repositório `luishm27/tech-store`. (Por ser público, também dá para colar a URL do repositório.)
4. Preencha:

   | Campo | Valor |
   |---|---|
   | Name | `tech-store-api` (vira parte da URL) |
   | Language | `Node` |
   | Branch | `main` |
   | Root Directory | `backend` |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance Type | **Free** |

5. Em **Environment Variables**, adicione (valores na [seção 6](#6-variáveis-de-ambiente)): `NODE_VERSION`, `ADMIN_USER`, `ADMIN_PASSWORD`, `JWT_SECRET`.
6. (Recomendado) Em **Advanced → Health Check Path**, informe `/api/status`.
7. Clique em **Create Web Service** e aguarde o log mostrar `API rodando em ...`. A URL fica no topo da página, no formato `https://tech-store-api.onrender.com`.
8. **Teste:** abra `https://<sua-url>.onrender.com/api/status` no navegador. Deve aparecer:
   ```json
   {"servidor":"online","banco":"conectado","totalTabelas":8,"tabelas":[...]}
   ```
   Abra também `/api/produtos`: devem aparecer os produtos de demonstração.

> Copie a URL do backend (sem barra no final). Você vai usá-la no próximo passo.

### 5.2 Frontend no Cloudflare Pages

1. Entre em <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → aba **Pages** → **Connect to Git**.
   *(Os nomes dos botões podem variar um pouco conforme a versão do painel.)*
2. Autorize o GitHub e escolha `luishm27/tech-store`.
3. Configure o build:

   | Campo | Valor |
   |---|---|
   | Project name | `tech-store` (vira `tech-store.pages.dev`) |
   | Production branch | `main` |
   | Framework preset | `Vite` (ou `None`) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | *(deixe vazio / raiz)* |

4. Em **Environment variables**, adicione:

   | Nome | Valor |
   |---|---|
   | `VITE_API_URL` | `https://tech-store-api.onrender.com` *(a URL real do seu backend, sem `/` no final)* |
   | `NODE_VERSION` | `22` |

5. Clique em **Save and Deploy**. Em cerca de 1 a 2 minutos o site fica no ar em `https://<projeto>.pages.dev`.

**Alternativa sem GitHub (upload direto):** no seu computador, rode
```bash
VITE_API_URL=https://tech-store-api.onrender.com npm run build
```
(no Windows PowerShell: `$env:VITE_API_URL="https://tech-store-api.onrender.com"; npm run build`) e, no Cloudflare, use **Upload assets** arrastando a pasta `dist`. Cada atualização exige refazer o build e o upload.

---

## 6. Variáveis de ambiente

### Render (backend)

| Variável | Valor | Observação |
|---|---|---|
| `NODE_VERSION` | `22` | Fixa a versão do Node. |
| `ADMIN_USER` | ex.: `admin` | Usuário do painel administrativo. |
| `ADMIN_PASSWORD` | senha forte | Não reutilize a senha de testes locais. |
| `JWT_SECRET` | texto aleatório longo | Gere com: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `PORT` | *(não cadastrar)* | O Render define sozinho. |

### Cloudflare Pages (frontend)

| Variável | Valor | Observação |
|---|---|---|
| `VITE_API_URL` | `https://<servico>.onrender.com` | Lida **no build**; mudou → novo deploy. |
| `NODE_VERSION` | `22` | O Vite 8 exige Node 20.19+ ou 22.12+. |

> Senhas e segredos ficam apenas nos painéis dos serviços, nunca no código nem no GitHub.

---

## 7. Teste final (checklist)

Faça nesta ordem, abrindo o site em uma **aba anônima**:

- [ ] `https://<render>/api/status` responde `servidor: online`.
- [ ] `https://<pages>.pages.dev` abre a loja e lista os 4 produtos de demonstração.
- [ ] Adicionar ao carrinho e finalizar uma compra de teste funciona.
- [ ] O painel administrativo abre, o login com `ADMIN_USER` / `ADMIN_PASSWORD` funciona e as abas carregam (produtos, estoque, vendas, empresas, orçamentos).
- [ ] No DevTools (F12 → Network), as chamadas vão para `...onrender.com` e **nenhuma** para `localhost`.
- [ ] (Opcional) Consulta de CNPJ no cadastro de empresas.

---

## 8. Persistência de dados e limitações do plano gratuito

### O que acontece com os dados

O backend grava tudo em um arquivo SQLite (`backend/tech_store.db`) dentro do próprio serviço. No plano gratuito do Render o disco é **efêmero**, então:

> **O banco volta vazio e vendas ou cadastros feitos pelo site somem** a cada redeploy, reinício ou hibernação do serviço (o Render também pode reiniciar um serviço gratuito a qualquer momento).

Na prática:

| Situação | O que acontece |
|---|---|
| O backend reinicia ou hiberna | O banco é recriado vazio com as 4 categorias padrão e os 4 produtos de demonstração. |
| Vendas, produtos, empresas e orçamentos criados pelo site | **Somem** no próximo reinício. |
| Alguém faz `git push` | Novo deploy → banco recriado. |
| A loja abre vazia? | Não: o seed devolve os produtos de demonstração automaticamente. |

Isso é adequado para demonstração e entrega de trabalho acadêmico. Para guardar dados de verdade seria necessário um disco persistente (plano pago do Render) ou um banco externo.

### Demais limitações

| Limitação | Efeito | Como lidar |
|---|---|---|
| **Hibernação (Render):** o serviço dorme após 15 min sem tráfego | O primeiro acesso depois disso demora cerca de 1 minuto | Abra `/api/status` antes de uma apresentação para "acordar" o backend. Um serviço gratuito de ping (ex.: UptimeRobot, a cada 5 min) em `/api/status` também mantém o serviço acordado. O Render oferece 750 h gratuitas por mês por workspace, o que cobre 1 serviço ligado o mês inteiro. |
| **Postgres gratuito do Render** | Expira 30 dias após a criação | Não é uma saída permanente |
| **Cloudflare Pages** | Sem hibernação; o site estático fica sempre disponível | — |

---

## 9. Solução de problemas

| Sintoma | Causa provável | Solução |
|---|---|---|
| Loja mostra "Não foi possível conectar à loja" | Backend hibernando **ou** `VITE_API_URL` ausente/errada | Espere ~1 min e recarregue. Se persistir, veja no DevTools (Network) para onde vão as chamadas; se forem para `localhost`, defina `VITE_API_URL` e refaça o deploy do Pages. |
| Console: *blocked: mixed content* | `VITE_API_URL` começa com `http://` | Use `https://...` |
| URLs com `//api/...` | Barra final em `VITE_API_URL` | Remova a `/` do final e refaça o deploy |
| Console: erro de CORS | A requisição não chegou ao backend (hibernando, 502 ou URL errada) | Abra `/api/status` direto no navegador; se não responder, veja os **Logs** no Render |
| Log do Render: `Configure ADMIN_USER, ADMIN_PASSWORD e JWT_SECRET` | Variáveis não cadastradas | Cadastre em **Environment** (o Render reinicia sozinho) |
| Render: `No open ports detected` / deploy não conclui | Start Command ou Root Directory incorretos | Confirme Root Directory `backend` e Start Command `npm start` |
| Render: `Cannot find module` / erro de `sql.js` | Root Directory não está como `backend` | Corrija em **Settings → Root Directory** |
| Login retorna "Usuário ou senha incorretos" | Credenciais diferentes das variáveis do Render | Confira `ADMIN_USER` / `ADMIN_PASSWORD` (diferencia maiúsculas) |
| Build do Pages falha por versão do Node | Node abaixo de 20.19 | Defina `NODE_VERSION=22` |
| Produtos ou vendas cadastrados sumiram | Reinício/hibernação apagou o banco | Comportamento esperado do plano gratuito ([seção 8](#8-persistência-de-dados-e-limitações-do-plano-gratuito)); os produtos de demonstração voltam sozinhos |
| Mudei `VITE_API_URL` e nada mudou | A URL é gravada no build | Faça um novo deploy no Cloudflare Pages (Retry/Redeploy ou novo push) |

---

## 10. Como atualizar o site e rodar localmente

- **Mudou código:** `git add .` → `git commit` → `git push`. Render e Cloudflare Pages republicam automaticamente a partir do `main`. Cada redeploy do Render **reinicia o banco** (seção 8).
- **Mudou variável do Render:** o serviço reinicia sozinho (e o banco é recriado).
- **Mudou variável do Cloudflare:** é preciso um novo deploy para valer.
- **Rodar localmente:**
  ```bash
  # Backend (crie backend/.env com ADMIN_USER, ADMIN_PASSWORD e JWT_SECRET)
  cd backend && npm install && npm run dev

  # Frontend (em outro terminal, na raiz)
  npm install && npm run dev
  ```

---

## 11. Referências

- Render — limites do plano gratuito: <https://render.com/docs/free>
- Cloudflare Pages — imagem de build e `NODE_VERSION`: <https://developers.cloudflare.com/pages/configuration/build-image/>
- Cloudflare Pages — configuração de build: <https://developers.cloudflare.com/pages/configuration/build-configuration/>
- Vite — variáveis de ambiente (`VITE_*`): <https://vite.dev/guide/env-and-mode>
