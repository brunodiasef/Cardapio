#!/usr/bin/env python3
"""Recorta fotos da casa (com faixa de nome embaixo) e salva em img/itens/<id>.webp.

Uso: python3 scripts/fotos_casa.py ID=arquivo.jpg [ID=arquivo.jpg ...]
A faixa branca com o nome é detectada sozinha e fica de fora do recorte.
"""
import sys
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent


def topo_da_faixa(img):
    """Primeira linha (de baixo para cima) de uma faixa branca larga no terço inferior."""
    cinza = img.convert("L")
    w, h = cinza.size
    px = cinza.load()
    x0, x1 = int(w * 0.3), int(w * 0.7)
    linhas_brancas = [y for y in range(int(h * 0.6), h)
                      if sum(px[x, y] > 235 for x in range(x0, x1, 2)) > 0.9 * (x1 - x0) / 2]
    return min(linhas_brancas) if linhas_brancas else h


def preparar(origem, destino):
    img = Image.open(origem).convert("RGB")
    w, h = img.size
    base = topo_da_faixa(img) - int(h * 0.01)
    # tira a moldura (fundo do restaurante) e a faixa do nome
    img = img.crop((int(w * 0.06), int(h * 0.05), int(w * 0.94), base))
    w, h = img.size
    alvo = 4 / 3
    if w / h > alvo:
        nw = int(h * alvo); img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / alvo); img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    img.resize((800, 600), Image.LANCZOS).save(destino, "WEBP", quality=82)


if __name__ == "__main__":
    for par in sys.argv[1:]:
        item, arquivo = par.split("=", 1)
        preparar(arquivo, RAIZ / "img" / "itens" / f"{item}.webp")
        print("ok", item)
