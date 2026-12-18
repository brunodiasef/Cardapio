// Painel do garçom: recebe na hora os pedidos enviados pelas mesas.
import { pedidos, modo } from "./pedidos.js";
import { dinheiro, esc } from "./util.js";
import { icone } from "./icones.js";

const $ = (s) => document.querySelector(s);
const CHAVE_NOME = "cardapio:garcom-nome";
const ATRASO_MIN = 5; // pedido novo há mais de 5 minutos fica em destaque

const estado = { nome: localStorage.getItem(CHAVE_NOME) || "", lista: [], vistos: null, som: true, parar: null };

function mostrar(id) {
  for (const t of ["tela-sem-banco", "tela-entrar", "tela-nome", "painel"]) $(`#${t}`).hidden = t !== id;
}

/* ================= Som, vibração e tela acesa ================= */

let audio;
function destravarSom() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {}
}
function tocar() {
  if (!estado.som || !audio) return;
  const t = audio.currentTime;
  [[880, 0], [1175, 0.18], [880, 0.36]].forEach(([freq, atraso]) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    o.type = "sine";
    g.gain.setValueAtTime(0.0001, t + atraso);
    g.gain.exponentialRampToValueAtTime(0.4, t + atraso + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + atraso + 0.16);
    o.connect(g).connect(audio.destination);
    o.start(t + atraso);
    o.stop(t + atraso + 0.18);
  });
  navigator.vibrate?.([200, 100, 200]);
}

let trava;
async function manterAcesa() {
  try { trava = await navigator.wakeLock?.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !$("#painel").hidden) manterAcesa();
});

function rotuloSom() {
  $("#botao-som").innerHTML = estado.som ? `${icone("sino")} Som` : `${icone("sino-mudo")} Mudo`;
}
rotuloSom();
$("#botao-som").addEventListener("click", (e) => {
  estado.som = !estado.som;
  e.currentTarget.setAttribute("aria-pressed", estado.som);
  rotuloSom();
  if (estado.som) { destravarSom(); tocar(); }
});

/* ================= Lista de pedidos ================= */

function tempo(criado) {
  const min = Math.floor((Date.now() - criado) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  return new Date(criado).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function cartao(p) {
  const atrasado = p.status === "novo" && Date.now() - p.criado > ATRASO_MIN * 60000;
  const conta = p.tipo === "conta";
  const acoes = conta ? {
    novo: `<button class="botao" data-pegar="${esc(p.id)}">Peguei</button>`,
    recebido: `<span class="com">Com ${esc(p.garcom || "alguém")}</span><button class="botao botao--verde" data-pagar="${esc(p.id)}">Marcar como paga</button>`,
    pago: `<span class="com">Paga${p.garcom ? ` · ${esc(p.garcom)}` : ""}</span>`,
    cancelado: `<span class="com">Cancelada${p.garcom ? ` · ${esc(p.garcom)}` : ""}</span>`,
  }[p.status] || "" : {
    novo: `<button class="botao" data-pegar="${esc(p.id)}">Peguei</button>`,
    recebido: `<span class="com">Com ${esc(p.garcom || "alguém")}</span><button class="botao botao--verde" data-entregar="${esc(p.id)}">Entregue</button>`,
    entregue: `<span class="com">Entregue${p.garcom ? ` · ${esc(p.garcom)}` : ""}</span>`,
    cancelado: `<span class="com">Cancelado${p.garcom ? ` · ${esc(p.garcom)}` : ""}</span>`,
  }[p.status] || "";
  return `
    <article class="pedido pedido--${esc(p.status)} ${conta ? "pedido--conta" : ""} ${atrasado ? "pedido--atrasado" : ""}">
      <header class="pedido__topo">
        <strong class="pedido__mesa">${conta ? `${icone("conta")} Conta · ` : ""}Mesa ${esc(p.mesa)}</strong>
        <span class="pedido__tempo">${tempo(p.criado)}</span>
      </header>
      <ul class="pedido__itens">
        ${(p.itens || []).map((l) => `<li><b>${esc(l.qtd)}×</b><span>${esc(l.nome)}${l.rotulo ? ` <small>${esc(l.rotulo)}</small>` : ""}</span></li>`).join("")}
      </ul>
      ${p.obs ? `<p class="pedido__obs">${icone(conta ? "cartao" : "nota")} ${esc(p.obs)}</p>` : ""}
      <footer class="pedido__rodape">
        <span class="pedido__total">${conta ? "<small>Total a cobrar</small> " : ""}${dinheiro(p.total || 0)}</span>
        <div class="pedido__acoes">
          ${["novo", "recebido"].includes(p.status) ? `<button class="cancelar" data-cancelar="${esc(p.id)}" aria-label="Cancelar pedido da mesa ${esc(p.mesa)}">Cancelar</button>` : ""}
          ${acoes}
        </div>
      </footer>
    </article>`;
}

function desenhar() {
  const grupos = { novo: [], recebido: [], fim: [] };
  for (const p of estado.lista) (grupos[p.status] || grupos.fim).push(p);
  grupos.novo.sort((a, b) => a.criado - b.criado); // o mais antigo primeiro
  grupos.recebido.sort((a, b) => a.criado - b.criado);
  const vazio = (t) => `<p class="vazio">${t}</p>`;
  $("#lista-novos").innerHTML = grupos.novo.map(cartao).join("") || vazio("Nenhum pedido novo.");
  $("#lista-andamento").innerHTML = grupos.recebido.map(cartao).join("") || vazio("Nada em andamento.");
  $("#lista-entregues").innerHTML = grupos.fim.map(cartao).join("") || vazio("Nenhum ainda.");
  $("#n-novos").textContent = grupos.novo.length;
  $("#n-andamento").textContent = grupos.recebido.length;
  $("#n-entregues").textContent = grupos.fim.length;
  document.title = `${grupos.novo.length ? `(${grupos.novo.length}) ` : ""}Pedidos · Pedra do Elefante`;
}

function receber(lista) {
  $("#faixa-erro").hidden = true;
  const novos = lista.filter((p) => p.status === "novo").map((p) => p.id);
  if (estado.vistos && novos.some((id) => !estado.vistos.has(id))) tocar();
  estado.vistos = new Set([...(estado.vistos || []), ...novos]);
  estado.lista = lista;
  desenhar();
}

function erro(e) {
  console.error(e);
  const semAcesso = String(e?.code || e).includes("permission");
  $("#faixa-erro").textContent = semAcesso
    ? "Esta conta não tem acesso aos pedidos. Peça ao dono para liberar o seu e-mail."
    : "Sem conexão com os pedidos. Verifique a internet; a lista volta sozinha.";
  $("#faixa-erro").hidden = false;
}

async function acao(id, campos, botao) {
  botao.disabled = true;
  try {
    await pedidos.atualizar(id, campos);
  } catch (e) {
    botao.disabled = false;
    erro(e);
  }
}

$("#painel").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.pegar) acao(b.dataset.pegar, { status: "recebido", garcom: estado.nome }, b);
  else if (b.dataset.entregar) acao(b.dataset.entregar, { status: "entregue" }, b);
  else if (b.dataset.pagar && confirm("Confirmar que esta conta foi paga?")) acao(b.dataset.pagar, { status: "pago" }, b);
  else if (b.dataset.cancelar && confirm("Cancelar? O cliente vê como cancelado.")) {
    acao(b.dataset.cancelar, { status: "cancelado", garcom: estado.nome }, b);
  }
});

setInterval(() => { if (!$("#painel").hidden) desenhar(); }, 30000);

/* ================= Início ================= */

async function comecar() {
  destravarSom();
  manterAcesa();
  $("#topo-garcom").textContent = estado.nome;
  $("#botao-som").hidden = false;
  $("#faixa-demo").hidden = modo !== "demo";
  mostrar("painel");
  estado.parar?.();
  estado.vistos = null;
  estado.parar = await pedidos.ouvir(receber, erro);
}

$("#form-nome").addEventListener("submit", (e) => {
  e.preventDefault();
  estado.nome = e.target.nome.value.trim().slice(0, 20);
  localStorage.setItem(CHAVE_NOME, estado.nome);
  comecar();
});

$("#form-entrar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  $("#erro-entrar").textContent = "";
  try {
    await pedidos.entrar(f.email.value.trim(), f.senha.value);
  } catch (erro) {
    $("#erro-entrar").textContent = erro?.message || "E-mail ou senha incorretos.";
  }
});

$("#sair").addEventListener("click", async () => {
  estado.parar?.();
  estado.parar = null;
  await pedidos.sair();
});

if (modo === "whatsapp") {
  mostrar("tela-sem-banco");
} else {
  pedidos.aoMudarUsuario(async (usuario) => {
    $("#sair").hidden = !usuario || modo === "demo";
    if (!usuario) {
      estado.parar?.();
      mostrar("tela-entrar");
      return;
    }
    // Garçom cadastrado pelo dono: o nome vem do cadastro. Login de equipe: ele digita o nome.
    let perfil = null;
    try { perfil = usuario.uid ? await pedidos.perfil(usuario.uid) : null; } catch {}
    if (perfil && !perfil.ativo) {
      await pedidos.sair();
      $("#erro-entrar").textContent = "Seu acesso foi desligado. Fale com o dono do restaurante.";
      return;
    }
    const campo = $("#form-nome").nome;
    campo.readOnly = Boolean(perfil);
    $("#titulo-nome").textContent = perfil ? `Olá, ${perfil.nome}!` : "Quem está no turno?";
    $("#texto-nome").textContent = perfil
      ? "Toque no botão para começar. Os pedidos chegam com som e vibração."
      : "Seu nome aparece para os colegas quando você pega um pedido.";
    campo.closest("label").hidden = Boolean(perfil);
    // Sempre pede um toque antes de começar: é o que libera o som no celular
    campo.value = perfil?.nome || estado.nome || (usuario.email || "").split("@")[0].replace(/^demonstracao$/, "");
    mostrar("tela-nome");
  });
}
