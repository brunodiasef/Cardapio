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
python -m http.server 8080
# abra http://localhost:8080 (cardápio) e http://localhost:8080/admin.html (painel)
```

### Banco de dados: Firebase

O site usa o projeto Firebase **pedra-do-elefante-cardapio** (plano grátis Spark), com o banco
Firestore em São Paulo (`southamerica-east1`) e login por e-mail/senha. A configuração
pública fica em `js/config.js`; quem protege os dados são as regras em `firebase/firestore.rules`.

Como os dados ficam guardados (para gastar poucas leituras; o plano grátis dá 50 mil por dia):

- `cardapio/atual`: o cardápio inteiro num documento só. Cada visita ao cardápio = 1 leitura.
- `fotos/lote-1`, `fotos/lote-2`…: as fotos trocadas pelo painel (~50–80 KB cada), em pacotes de
  até ~900 KB. O celular guarda os pacotes e só baixa de novo quando mudam.
- As fotos que já vêm com o site (`img/itens/*.webp`) continuam como arquivos e não gastam leitura.
- Enquanto `cardapio/atual` não existir, o cardápio continua vindo de `data/menu.json`.
- `pedidos/{id}`: os pedidos das mesas.

**Primeira vez (uma vez só):**

1. Em **Authentication > Users**, crie um usuário para o dono e um para os garçons (e-mail e senha).
2. Copie o **UID** de cada um e troque `UID_DO_DONO` e `UID_DOS_GARCONS` em `firebase/firestore.rules`.
   Publique as regras (`firebase deploy --only firestore`, ou cole em Firestore Database > Regras).
3. Em `js/config.js`, mude `PEDIDOS_NO_FIREBASE` para `true` (antes disso, o pedido da mesa vai
   pelo WhatsApp, porque ninguém conseguiria ver os pedidos no Firebase).
4. O dono entra em `admin.html` e toca em **Enviar cardápio para o banco**. Pronto: daí em diante,
   o que ele muda no painel vale para todos os clientes.

O rodapé do painel mostra o UID de quem está conectado, para conferir.

**Sem Firebase** (`FIREBASE_CONFIG = null`), o site roda em **modo demonstração**: lê
`data/menu.json` e o painel salva as alterações só no navegador de quem editou.

### Pedidos

Os garçons abrem `garcom.html`, entram com e-mail e senha, digitam o nome e deixam a tela aberta.
Em `localhost`, sem os pedidos no Firebase, o modo de teste já vem ligado (entre abas do mesmo
navegador); no site publicado, `?demo=1` liga o mesmo modo.

### Testar no computador com o Firebase Emulator

Para testar gravações sem mexer no banco de verdade: rode o emulador (Firestore na porta 8081,
Auth na 9099) com uma cópia das regras e abra `http://localhost:8080/?emulador=1` ou
`admin.html?emulador=1`. O endereço com `?emulador=1` só vale em `localhost`.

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

- `data/menu.json`: o cardápio transcrito do impresso (usado até o cardápio ir para o Firestore).
  Itens com `"conferir"` precisam de confirmação com o restaurante.

## Estrutura

```
index.html            cardápio público
admin.html            painel do dono
garcom.html           painel do garçom (pedidos das mesas)
css/                  estilos (base, cardápio, painel)
js/app.js             lógica do cardápio e da "Minha mesa"
js/admin.js           lógica do painel
js/dados.js           leitura e gravação do cardápio (Firestore ou modo demonstração)
js/firebase.js        carrega o Firebase só quando precisa
js/pedidos.js         envio e acompanhamento dos pedidos (Firebase, teste ou WhatsApp)
js/garcom.js          lógica do painel do garçom
js/config.js          conexão com o Firebase
firebase/             regras de segurança do Firestore
firebase.json         configuração do Firebase CLI (regras, login)
data/                 cardápio e créditos das fotos
img/                  ícones e fotos dos itens
scripts/              utilitários (fotos)
sw.js                 service worker (funciona com sinal fraco)
```
