#!/usr/bin/env python3
"""Baixa fotos ilustrativas (licença livre) do Wikimedia Commons para cada item.

Uso:
    python3 scripts/fotos.py            # baixa só o que falta
    python3 scripts/fotos.py --forcar   # baixa tudo de novo
    python3 scripts/fotos.py --candidatos ID   # lista opções para um item

Para trocar a foto de um item, ajuste a busca em BUSCAS (ou escolha outra
posição com "#n", ex.: "picanha grill#2") e rode com --forcar.
As fotos saem em img/itens/<id>.webp e os créditos em data/creditos.json.
"""
import io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "img" / "itens"
CREDITOS = RAIZ / "data" / "creditos.json"
API = "https://commons.wikimedia.org/w/api.php"
UA = "CardapioDigital/1.0 (cardapio de demonstracao)"

BUSCAS = {
    "esp-carne-de-sol": "carne de sol",
    "esp-costela-boi": "costela bovina churrasco",
    "esp-alcatra": "churrasco",
    "esp-picanha": "picanha",
    "esp-costela-carneiro": "lamb ribs grilled",
    "esp-carne-porco": "pork skewer grilled",
    "un-calabresa": "grilled sausage skewer",
    "un-frango-tulipa": "chicken drumettes grilled",
    "un-queijo-cabacinha": "queijo coalho",
    "por-fritas-queijo-bacon": "cheese fries bacon",
    "por-file-fritas": "filé com fritas",
    "por-carne-sol-fritas": "carne de sol mandioca",
    "por-frango-passarinho": "frango a passarinho",
    "por-linguica-torresmo-queijo": "torresmo",
    "por-queijo-empanado": "fried cheese sticks",
    "por-pastel-camarao": "pastel frito",
    "por-pastel-siri": "pastel brazilian fried",
    "por-pastel-carne-queijo": "pastéis",
    "por-torresmo-rolo": "pork belly roll",
    "por-torresminho": "chicharrón",
    "por-file-traira": "fried fish fillet",
    "por-file-peixe": "isca de peixe",
    "por-peroa-frito": "whole fried fish plate",
    "por-camarao-vg": "fried shrimp",
    "por-moqueca-robalo": "moqueca",
    "bot-carne-sol-feijao": "caldo de feijão",
    "bot-cudiguim-feijao": "feijão com linguiça",
    "bot-dobradinha": "dobradinha",
    "bot-moela": "moela",
    "bot-lingua": "língua de boi",
    "bot-rabada": "rabada",
    "bot-costela-porco": "pork ribs",
    "bot-lingua-crispy": "beef tongue stew",
    "gua-arroz": "white rice bowl",
    "gua-farofa": "farofa",
    "gua-vinagrete": "vinagrete molho",
    "gua-tropeiro": "feijão tropeiro",
    "dom-arroz-rabada": "risotto meat",
    "dom-carreteiro": "arroz carreteiro",
    "dom-galinha": "polenta frita",
    "sob-pudim": "pudim de leite",
    "sob-petit-gateau": "petit gateau",
    "sob-delicia-fv": "panna cotta berries",
    "cer-brahma": "beer glass bottle",
    "cer-antarctica": "beer bottle table",
    "cer-antarctica-original": "lager beer glass",
    "cer-heineken": "Heineken bottle",
    "cer-amstel": "Amstel beer",
    "cer-stella": "Stella Artois",
    "cer-stella-gold": "Stella Artois glass",
    "cer-spaten": "Spaten beer",
    "cer-corona": "Corona beer lime",
    "cer-heineken-zero": "Heineken 0.0",
    "cer-corona-zero": "Corona beer bottle",
    "dri-pedra-elefante": "red cocktail gin",
    "dri-gameleira": "passion fruit cocktail",
    "dri-escadaria": "tropical cocktail",
    "dri-clericot": "clericot",
    "dri-caipivodka": "caipiroska",
    "dri-gin-tonica": "gin tonic",
    "dri-caipirinha": "caipirinha",
    "dri-soda-italiana": "italian soda",
    "dri-moscow-mule": "moscow mule",
    "dri-aperol": "aperol spritz",
    "dri-pina-colada": "piña colada",
    "sa-refrigerante": "soft drink glass ice",
    "sa-suco-maracuja": "passion fruit juice",
    "sa-suco-goiaba": "guava juice",
    "sa-suco-caju": "cashew juice",
    "sa-suco-acerola": "acerola juice",
    "sa-suco-laranja": "orange juice glass",
    "beb-agua": "bottled water",
    "beb-agua-gas": "sparkling water glass",
    "beb-tonica": "tonic water",
    "beb-agua-coco": "coconut water",
    "beb-skol-beats": "Skol Beats",
    "beb-h2o": "lemon soda bottle",
    "beb-red-bull": "Red Bull can",
    "beb-gatorade": "Gatorade bottle",
    "dos-whisky": "whisky glass",
    "dos-vodka": "vodka shot",
    "dos-campari": "campari",
    "dos-aperol": "aperol bottle",
    "dos-vinho": "red wine glass",
    "dos-paratudo": "cachaça dose",
    "dos-gengibre": "ginger liqueur",
    "dos-cachaca-piont": "cachaça",
    "dos-cachaca-princesa-isabel": "cachaça garrafa",
    "dos-cachaca-seleta": "cachaça Seleta",
}


def abrir(url, timeout=60):
    """GET com novas tentativas (o Commons limita o ritmo das requisições)."""
    for tentativa in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if tentativa == 5:
                raise
            time.sleep(15 * (tentativa + 1))


def api(params):
    params = {**params, "format": "json"}
    return json.loads(abrir(API + "?" + urllib.parse.urlencode(params)))


def limpar(html):
    return re.sub(r"<[^>]+>", "", html or "").strip()


def candidatos(busca, limite=12):
    dados = api({
        "action": "query", "generator": "search", "gsrsearch": f"{busca} filetype:bitmap",
        "gsrnamespace": 6, "gsrlimit": limite, "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 960,
    })
    paginas = sorted((dados.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 0))
    saida = []
    for p in paginas:
        info = (p.get("imageinfo") or [{}])[0]
        if info.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
            continue
        if info.get("width", 0) < 500:
            continue
        meta = info.get("extmetadata", {})
        saida.append({
            "titulo": p["title"],
            # thumb.wikimedia.org e upload.wikimedia.org servem o mesmo arquivo
            "thumb": (info.get("thumburl") or info["url"]).split("?")[0].replace("//thumb.wikimedia.org/", "//upload.wikimedia.org/"),
            "pagina": info.get("descriptionurl"),
            "autor": limpar(meta.get("Artist", {}).get("value")),
            "licenca": limpar(meta.get("LicenseShortName", {}).get("value")),
        })
    return saida


def baixar(url, destino):
    img = Image.open(io.BytesIO(abrir(url))).convert("RGB")
    # recorte 4:3 centralizado, 800x600
    w, h = img.size
    alvo = 4 / 3
    if w / h > alvo:
        nw = int(h * alvo); img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / alvo); img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    img = img.resize((800, 600), Image.LANCZOS)
    img.save(destino, "WEBP", quality=78)


def main():
    args = sys.argv[1:]
    if args[:1] == ["--candidatos"]:
        busca = BUSCAS[args[1]].split("#")[0]
        for i, c in enumerate(candidatos(busca), 1):
            print(f"#{i} {c['titulo']}  [{c['licenca']}]")
        return
    forcar = "--forcar" in args
    so = [a for a in args if not a.startswith("--")]
    DESTINO.mkdir(parents=True, exist_ok=True)
    creditos = json.loads(CREDITOS.read_text()) if CREDITOS.exists() else {}
    for item_id, busca in BUSCAS.items():
        if so and item_id not in so:
            continue
        arquivo = DESTINO / f"{item_id}.webp"
        if arquivo.exists() and not forcar:
            continue
        termo, _, pos = busca.partition("#")
        pos = int(pos or 1)
        try:
            lista = candidatos(termo)
            if len(lista) < pos:
                print(f"!! {item_id}: nenhum resultado para '{termo}'"); continue
            c = lista[pos - 1]
            baixar(c["thumb"], arquivo)
            creditos[item_id] = {k: c[k] for k in ("titulo", "pagina", "autor", "licenca")}
            print(f"ok {item_id}: {c['titulo']}")
        except Exception as e:  # segue para o próximo item
            print(f"!! {item_id}: {e}")
        time.sleep(4)
    CREDITOS.write_text(json.dumps(creditos, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
