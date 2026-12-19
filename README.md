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
  Os painéis do garçom e do dono também podem ir para a tela inicial, cada um com seu nome ("Pedidos" e "Painel"): `garcom.webmanifest` e `admin.webmanifest`.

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
- `pedidos/{id}`: os pedidos das mesas e os pedidos de conta (`tipo: "conta"`).
- `equipe/{uid}`: os garçons cadastrados pelo dono.

**Usuários:**
- **Dono:** o UID está em `firebase/firestore.rules` (função `dono()`). Só ele altera o cardápio.
- **Garçons:** o dono cadastra cada um na aba **Garçons** do painel (nome, e-mail e senha). Cada garçom
  entra no painel de pedidos com a própria conta e o nome dele aparece sozinho. Para tirar o acesso,
  o dono desliga o garçom na mesma aba (a conta continua existindo; para apagar de vez, use
  Authentication > Users no Firebase). Os cadastros ficam em `equipe/{uid}`.
- **Login de equipe:** a conta compartilhada criada no começo continua funcionando (UID na função
  `equipe()`); quem usa ela digita o próprio nome ao abrir o painel.

**Primeira vez:** o dono entra em `admin.html` e toca em **Enviar cardápio para o banco**. Daí em
diante, o que ele muda no painel vale para todos os clientes.

Os pedidos das mesas vão pelo Firebase (`PEDIDOS_NO_FIREBASE = true` em `js/config.js`). Com
`false`, eles vão pelo WhatsApp do restaurante.

O rodapé do painel mostra o UID de quem está conectado, para conferir.

**Sem Firebase** (`FIREBASE_CONFIG = null`), o site roda em **modo demonstração**: lê
`data/menu.json` e o painel salva as alterações só no navegador de quem editou.

### Pedidos e conta

Os garçons abrem `garcom.html`, entram com e-mail e senha e deixam a tela aberta.

1. O cliente monta o pedido em **Minha mesa** e envia. O garçom toca em **Peguei** e depois em **Entregue**.
2. Depois de algum pedido entregue, aparece para o cliente o botão **Pedir a conta**: ele confere os
   itens, escolhe os 10%, divide por pessoa e diz como vai pagar (cartão, Pix ou dinheiro).
3. A conta chega no painel do garçom como um cartão **🧾 Conta**, com o total a cobrar e a forma de
   pagamento. Ele toca em **Peguei** (o cliente vê que ele está trazendo a conta) e, depois de
   receber, em **Marcar como paga**. Aí a comanda do celular do cliente fecha sozinha.

**Mesa inteira (vários celulares na mesma mesa).** Qualquer pessoa da mesa pode ler o QR code e pedir, e cada
celular tem a sua comanda: a conta pedida por um cliente traz só o que saiu do celular dele. Quem junta a mesa
é o painel do garçom (`js/mesas.js`):

- O cartão da conta mostra **Mesa inteira** (com e sem os 10%) e lista o que foi pedido em outros celulares e
  não está naquela conta. **Marcar como paga** quita só aquela conta; **Mesa inteira paga** quita tudo.
- A seção **Mesas abertas** mostra cada mesa com o que foi pedido e ainda não foi pago. **Mesa paga** zera a
  mesa para os próximos clientes: use também quando o cliente paga sem pedir a conta pelo celular.
- Nada a mais é gravado no banco: a soma sai da lista de pedidos (tudo o que foi pedido menos as contas pagas).
  "Mesa paga" grava uma conta já paga com o que faltava cobrar.

Com os pedidos no Firebase, o teste também vale em `localhost`: os pedidos vão para o banco de
verdade. Para testar sem mexer nele, use o emulador (abaixo).

### Testar no computador com o Firebase Emulator

Para testar gravações sem mexer no banco de verdade: rode o emulador (Firestore na porta 8081,
Auth na 9099) com uma cópia das regras e abra `http://localhost:8080/?emulador=1` ou
`admin.html?emulador=1`. O endereço com `?emulador=1` só vale em `localhost`.

## QR codes das mesas

Abra `qrcodes.html` (no painel do dono: **QR das mesas ↗**). A página gera um cartão por mesa,
4 por folha A4, cada um apontando para `…/Cardapio/?mesa=N`. Imprima, recorte na linha tracejada
e plastifique.

- **Hoje:** mesas de 1 a 20.
- **Mesa nova:** preencha "Da mesa" e "até a mesa" só com as novas (ex.: 21 até 24), toque em
  **Gerar** e depois em **Imprimir**. Não precisa mudar nada no site: o cardápio aceita mesas de 1 a 300.
- **Reimprimir uma mesa** (QR rasgado ou perdido): gere de N até N.
- Se o site mudar de endereço, troque `ENDERECO_DO_CARDAPIO` em `js/config.js` e imprima de novo.

Os QR codes são feitos com a biblioteca [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
(licença MIT), guardada em `js/vendor/qrcode.mjs`.

## Publicar

Qualquer hospedagem de site estático serve (Vercel, Netlify, GitHub Pages). Publique a pasta
inteira. Depois, gere o QR code apontando para o endereço publicado.

## Identidade visual

- **Cores:** madeira clara e preto carvão, como o cardápio impresso, com a brasa (laranja) para as ações.
  Botões com texto branco usam `--brasa-botao` (contraste 4,8:1). Tudo em `css/base.css`.
- **Fontes** (Google Fonts): **Zilla Slab** nos títulos (serifa grossa, de casa de carnes), **Archivo** no texto
  (legível em tamanho pequeno) e **Barlow Condensed** na logo, nas abas e nos rótulos (letras estreitas, como a logo).
- **Ícones:** de linha, desenhados no traço da logo, em `js/icones.js`. Não use emojis: eles mudam de desenho em cada celular.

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
qrcodes.html          QR codes das mesas para imprimir
proposta/             proposta comercial do cardápio (site com animações, fora do Google)
css/                  estilos (base, cardápio, painel)
js/app.js             lógica do cardápio e da "Minha mesa"
js/admin.js           lógica do painel
js/dados.js           leitura e gravação do cardápio (Firestore ou modo demonstração)
js/firebase.js        carrega o Firebase só quando precisa
js/pedidos.js         envio e acompanhamento dos pedidos (Firebase, teste ou WhatsApp)
js/garcom.js          lógica do painel do garçom
js/mesas.js           soma da mesa inteira (pedidos de todos os celulares) para o painel do garçom
js/config.js          conexão com o Firebase
firebase/             regras de segurança do Firestore
firebase.json         configuração do Firebase CLI (regras, login)
data/                 cardápio e créditos das fotos
img/                  ícones e fotos dos itens
scripts/              utilitários (fotos)
sw.js                 service worker (funciona com sinal fraco)
```
