# Cardápio digital · Pedra do Elefante Espetaria e Bar

Cardápio digital com fotos em todos os itens, feito para abrir pelo QR code da mesa.
Ele vem com um painel para o dono atualizar preços, fotos e disponibilidade sozinho.

## O que tem

**Para o cliente (`index.html`)**
- Capa com a identidade do restaurante (madeira e preto, com o traço da Pedra do Elefante).
- Abas de categoria fixas no topo, que acompanham a rolagem.
- Foto em todos os itens. Cards grandes para pratos e drinks, lista compacta para bebidas e guarnições.
- Seletor de tamanho no item: Meia/Inteira, 500g/1kg, 600ml/Long neck.
- **Minha mesa**: o cliente vai marcando o que quer e vê o total, com 10% opcional e divisão por pessoa. A tela "Mostrar ao garçom" exibe o pedido em letras grandes.
- Selos (Mais pedido, Novidade, Da casa, 0% álcool) e carrossel "Os queridinhos da casa".
- Itens esgotados ficam em cinza com o aviso "Esgotado hoje".
- Busca sem acento ("acai" encontra "açaí").
- Funciona como app (PWA): dá para "Adicionar à tela inicial" e abre rápido mesmo com sinal fraco.

**Pedido direto para o garçom (`garcom.html`)**
- Cada mesa tem um QR code com o número dela (`…/?mesa=12`).
- O cliente monta o pedido na "Minha mesa", confere e toca em **Enviar pedido ao garçom**.
- O pedido chega na hora no celular de todos os garçons, com som e vibração. Quem tocar em
  **Peguei** assume, e os outros veem quem está cuidando. Depois, **Entregue**.
- O cliente acompanha na tela dele: enviado, "João recebeu · a caminho", entregue.
- Sem o Firebase ligado, o mesmo botão envia o pedido pelo WhatsApp do restaurante.

**Para o dono (`admin.html`)**
- Mudar preço direto na lista, sem abrir nada.
- Marcar item como esgotado ou disponível com um toque.
- Editar nome, descrição, tamanhos/preços, selos e destaque.
- Trocar a foto pelo celular. Ela é recortada e reduzida automaticamente.
- Criar, ocultar e reordenar categorias.
- Editar Instagram, WhatsApp, endereço e horário.
- Lista de itens **a conferir** (preços e nomes pouco legíveis no cardápio impresso).

## Como rodar

É um site estático, sem etapa de build. Para testar no computador:

```bash
python3 -m http.server 8080
# abra http://localhost:8080 (cardápio) e http://localhost:8080/admin.html (painel)
```

### Modo demonstração x banco de dados

Enquanto `js/config.js` estiver vazio, o site roda em **modo demonstração**: lê
`data/menu.json`, e o painel salva as alterações só no navegador de quem editou.
Isso serve para apresentar ao dono.

Para valer de verdade, conecte o Supabase:

1. Crie um projeto no [Supabase](https://supabase.com) (o plano gratuito atende).
2. No **SQL Editor**, rode `supabase/schema.sql` e depois `supabase/seed.sql`.
3. Em **Authentication > Users**, crie o usuário do dono (e-mail e senha).
4. No SQL Editor, dê permissão de edição a ele:
   ```sql
   insert into administradores (user_id)
   select id from auth.users where email = 'email-do-dono@exemplo.com';
   ```
5. Em **Authentication > Sign In / Providers**, desligue "Allow new users to sign up".
6. Preencha `js/config.js` com a URL do projeto e a chave pública (anon/publishable),
   em **Project Settings > API**.

Qualquer pessoa pode ler o cardápio, mas só quem está em `administradores` consegue alterar
(regras de RLS em `supabase/schema.sql`).

### Pedidos pelo Firebase

1. Crie um projeto no [Firebase](https://console.firebase.google.com) (plano gratuito Spark).
2. **Firestore Database** > Criar banco > local `southamerica-east1` (São Paulo), modo produção.
3. Em **Regras**, cole `firebase/firestore.rules` e publique.
4. **Authentication** > Método de login > ative **E-mail/senha**. Em **Users**, crie um usuário
   para cada garçom (ou um usuário só para a equipe). Em Configurações, desligue o cadastro
   público ("User account management: Enable create").
5. No Firestore, crie a coleção `equipe` com um documento para cada usuário: o ID do documento
   é o **UID** do usuário (aparece em Authentication > Users); o conteúdo pode ser `nome: "João"`.
6. Em **Configurações do projeto** > Seus apps > Web, registre um app e copie o `firebaseConfig`
   para `js/config.js` (`FIREBASE_CONFIG`).

Os garçons abrem `garcom.html`, entram com e-mail e senha, digitam o nome e deixam a tela aberta.

Para testar sem Firebase, abra o cardápio e o painel com `?demo=1` no mesmo aparelho
(em `localhost` o modo de teste já vem ligado).

## Publicar

Qualquer hospedagem de site estático serve (Vercel, Netlify, GitHub Pages). Publique a pasta
inteira. Depois, gere o QR code apontando para o endereço publicado.

## Fotos

As fotos de `img/itens/` são **ilustrativas**, do Wikimedia Commons, com licença livre. Os
créditos ficam em `data/creditos.json` e aparecem em "Créditos das fotos", no rodapé.
**Antes de ir ao ar, troque-as pelas fotos reais dos pratos da casa**: pelo painel ou
substituindo o arquivo `img/itens/<id>.webp`.

Para baixar de novo ou trocar uma foto ilustrativa:

```bash
python3 scripts/fotos.py --candidatos esp-picanha   # lista opções
# ajuste a busca em BUSCAS (ex.: "picanha#2" usa a 2ª opção)
python3 scripts/fotos.py --forcar esp-picanha
```

### Fotos da casa

Para fotos reais com a faixa do nome embaixo (como as do Instagram do restaurante),
o script recorta a faixa e a moldura sozinho:

```bash
python3 scripts/fotos_casa.py bot-rabada=rabada.jpg por-torresminho=torresmo.jpg
```

## Dados

- `data/menu.json`: o cardápio transcrito do impresso. Itens com `"conferir"` precisam de
  confirmação com o restaurante.
- `scripts/gerar-seed.mjs`: gera `supabase/seed.sql` a partir do `menu.json`
  (`node scripts/gerar-seed.mjs`).

## Estrutura

```
index.html            cardápio público
admin.html            painel do dono
garcom.html           painel do garçom (pedidos das mesas)
css/                  estilos (base, cardápio, painel)
js/app.js             lógica do cardápio e da "Minha mesa"
js/admin.js           lógica do painel
js/dados.js           leitura e gravação (Supabase ou modo demonstração)
js/pedidos.js         envio e acompanhamento dos pedidos (Firebase, teste ou WhatsApp)
js/garcom.js          lógica do painel do garçom
js/config.js          conexão com o banco de dados (Supabase / Firebase)
firebase/             regras de segurança do Firestore
data/                 cardápio e créditos das fotos
img/                  ícones e fotos dos itens
supabase/             esquema do banco e dados iniciais
scripts/              utilitários (fotos, seed)
sw.js                 service worker (funciona com sinal fraco)
```
