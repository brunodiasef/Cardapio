// QR codes das mesas para imprimir. Cada um abre o cardápio com ?mesa=N.
// Para ter mais mesas, basta gerar de novo com o número novo: o cardápio aceita mesas de 1 a 300.
import qrcode from "./vendor/qrcode.mjs";
import { ENDERECO_DO_CARDAPIO } from "./config.js";

const $ = (s) => document.querySelector(s);
const CHAVE = "cardapio:qr-mesas";
const POR_FOLHA = 4;

const LOGO = `
  <svg class="cartao__logo" viewBox="0 -14 240 184" aria-hidden="true">
    <defs><path id="arco-qr" d="M30 92 A90 90 0 0 1 210 92"/></defs>
    <text class="cartao__arco"><textPath href="#arco-qr" startOffset="50%" text-anchor="middle">ESPETARIA E BAR</textPath></text>
    <g class="cartao__traco">
      <path d="M104 52 l32 0 M108 58 l24 0 M110 62 l-6 8 M130 62 l6 8"/>
      <path d="M120 50 c-5-6 1-10 0-16 c6 4 8 10 3 16 z"/>
      <path d="M58 150 c14-6 22-20 34-36 c12-16 26-24 44-22 c20 2 30 14 38 26 c6 9 14 14 22 16"/>
      <path d="M92 114 c6 8 6 18 2 30 M138 96 c6 12 10 26 2 40 c-4 7-10 10-18 12"/>
      <path d="M160 108 c4 6 4 12 0 16 M76 136 c4-2 8-2 10 2"/>
    </g>
  </svg>`;

export function enderecoDaMesa(n) {
  const url = new URL(ENDERECO_DO_CARDAPIO);
  url.searchParams.set("mesa", n);
  return url.href;
}

/** Desenha o QR como SVG nítido (um caminho só), bom para qualquer impressora. */
function svgDoQr(texto) {
  const qr = qrcode(0, "M"); // tamanho automático, correção média (aguenta sujeira e dobra)
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  const borda = 2;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + borda} ${y + borda}h1v1h-1z`;
  }
  const lado = n + borda * 2;
  return `<svg class="cartao__qr" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="QR code: ${texto}"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#1c1a17"/></svg>`;
}

function cartao(n) {
  const endereco = enderecoDaMesa(n);
  return `
    <article class="cartao">
      <div class="cartao__topo">
        ${LOGO}
        <span class="cartao__nome">PEDRA DO ELEFANTE</span>
      </div>
      <p class="cartao__mesa"><span>Mesa</span><strong>${n}</strong></p>
      ${svgDoQr(endereco)}
      <p class="cartao__chamada">Aponte a câmera do celular</p>
      <p class="cartao__sub">Veja o cardápio com fotos e faça o seu pedido direto ao garçom</p>
      <p class="cartao__url">${endereco.replace(/^https:\/\//, "")}</p>
    </article>`;
}

function gerar(de, ate) {
  const mesas = [];
  for (let n = de; n <= ate; n++) mesas.push(n);
  const folhas = [];
  for (let i = 0; i < mesas.length; i += POR_FOLHA) {
    folhas.push(`<section class="folha">${mesas.slice(i, i + POR_FOLHA).map(cartao).join("")}</section>`);
  }
  $("#folhas").innerHTML = folhas.join("");
  const nFolhas = folhas.length;
  $("#resumo").textContent = `${mesas.length} ${mesas.length === 1 ? "mesa" : "mesas"} · ${nFolhas} ${nFolhas === 1 ? "folha" : "folhas"} A4`;
}

const form = $("#form-mesas");
const salvo = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)); } catch { return null; } })();
form.de.value = salvo?.de || 1;
form.ate.value = salvo?.ate || 20;

form.addEventListener("submit", (e) => {
  e.preventDefault();
  let de = Math.max(1, Math.min(300, parseInt(form.de.value, 10) || 1));
  let ate = Math.max(1, Math.min(300, parseInt(form.ate.value, 10) || de));
  if (ate < de) [de, ate] = [ate, de];
  form.de.value = de;
  form.ate.value = ate;
  localStorage.setItem(CHAVE, JSON.stringify({ de, ate }));
  gerar(de, ate);
});
$("#imprimir").addEventListener("click", () => window.print());

gerar(Number(form.de.value), Number(form.ate.value));
