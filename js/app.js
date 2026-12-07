import { fonte } from "./dados.js";
import { dinheiro, esc, normalizar, precosValidos, SELOS } from "./util.js";
import { pedidos, modo as modoPedidos, STATUS, linkWhatsApp } from "./pedidos.js";

const $ = (s, el = document) => el.querySelector(s);

// Precisa vir antes de "estado": carregarMesa() usa este valor logo na criação dele.
const VALIDADE_MESA = 12 * 3600e3; // a comanda some sozinha depois de 12 horas

const estado = {
  dados: null,
  categoriasPorId: {},
  itensPorId: {},
  busca: "",
  mesa: carregarMesa(),
};

/* ================= Mesa (comanda pessoal) ================= */

function comandaVazia() {
  return { itens: [], taxa: true, pessoas: 1, pedidos: [], numero: null, inicio: null, conta: null };
}

function carregarMesa() {
  const vazia = comandaVazia();
  try {
    const m = JSON.parse(localStorage.getItem("cardapio:mesa"));
    if (m && Array.isArray(m.itens)) {
      if (m.inicio && Date.now() - m.inicio > VALIDADE_MESA) return { ...vazia, taxa: m.taxa ?? true };
      return { ...vazia, ...m, pedidos: m.pedidos || [] };
    }
  } catch {}
  return vazia;
}

function salvarMesa() {
  localStorage.setItem("cardapio:mesa", JSON.stringify(estado.mesa));
  atualizarBotaoMesa();
}

function adicionarNaMesa(item, preco, qtd = 1) {
  const chave = `${item.id}|${preco.rotulo}`;
  // Itens já enviados ficam fechados; o mesmo prato pedido de novo vira uma linha nova
  const existente = estado.mesa.itens.find((l) => l.chave === chave && !l.pedido);
  if (existente) existente.qtd += qtd;
  else estado.mesa.itens.push({ chave, id: item.id, nome: item.nome, rotulo: preco.rotulo, valor: Number(preco.valor), foto: item.foto.startsWith("data:") ? "" : item.foto, qtd });
  if (!estado.mesa.inicio) estado.mesa.inicio = Date.now();
  salvarMesa();
  const botao = $("#mesa-botao");
  botao.classList.remove("pulo"); void botao.offsetWidth; botao.classList.add("pulo");
  aviso(`${qtd}× ${item.nome} na sua mesa`);
}

/* Acompanha o status dos pedidos enviados (garçom recebeu, entregou) */
const assinaturas = {};
function acompanharPedido(p) {
  if (modoPedidos === "whatsapp" || assinaturas[p.id] || !["novo", "recebido"].includes(p.status)) return;
  assinaturas[p.id] = pedidos.acompanhar(p.id, (doc) => {
    if (!doc || (doc.status === p.status && doc.garcom === p.garcom)) return;
    p.status = doc.status;
    p.garcom = doc.garcom || "";
    salvarMesa();
    if (p.status === "recebido") aviso(`${p.garcom || "O garçom"} recebeu seu pedido 👍`);
    if (p.status === "entregue") aviso("Pedido entregue! Bom apetite. Quando quiser, peça a conta em Minha mesa.");
    if (p.status === "entregue" || p.status === "cancelado") {
      assinaturas[p.id].then((parar) => parar?.());
    }
    redesenharMesa?.();
  }).catch(() => { delete assinaturas[p.id]; });
}

/* ================= Conta ================= */

const FORMAS = ["Cartão", "Pix", "Dinheiro"];
const contaAberta = () => ["novo", "recebido", "whatsapp"].includes(estado.mesa.conta?.status);

/** Itens que já foram pedidos (e não cancelados): é o que entra na conta. */
function linhasDaConta() {
  const cancelados = new Set(estado.mesa.pedidos.filter((p) => p.status === "cancelado").map((p) => p.id));
  return estado.mesa.itens.filter((l) => l.pedido && !cancelados.has(l.pedido));
}

/** Pode pedir a conta: algum pedido já foi entregue (no WhatsApp: já enviado) e não há conta aberta. */
function podePedirConta() {
  const pronto = modoPedidos === "whatsapp"
    ? estado.mesa.pedidos.some((p) => p.status === "whatsapp")
    : estado.mesa.pedidos.some((p) => p.status === "entregue");
  return pronto && !contaAberta() && linhasDaConta().length > 0;
}

function textoConta(c) {
  if (c.status === "novo") return "Conta pedida · aguardando o garçom";
  if (c.status === "recebido") return `${c.garcom || "O garçom"} está trazendo a conta`;
  if (c.status === "pago") return "Conta paga ✓";
  if (c.status === "whatsapp") return "Conta pedida pelo WhatsApp";
  if (c.status === "cancelado") return "Pedido de conta cancelado";
  return c.status;
}

/** Conta paga: a comanda deste celular fecha (fica só o número da mesa e a escolha dos 10%). */
function fecharComanda() {
  estado.mesa = { ...comandaVazia(), numero: estado.mesa.numero, taxa: estado.mesa.taxa };
  salvarMesa();
}

function acompanharConta(c) {
  if (!c || modoPedidos === "whatsapp" || assinaturas[c.id] || !["novo", "recebido"].includes(c.status)) return;
  assinaturas[c.id] = pedidos.acompanhar(c.id, (doc) => {
    if (!doc || (doc.status === c.status && doc.garcom === c.garcom)) return;
    c.status = doc.status;
    c.garcom = doc.garcom || "";
    if (["pago", "cancelado"].includes(c.status)) assinaturas[c.id].then((parar) => parar?.());
    if (c.status === "pago") {
      fecharComanda();
      aviso("Conta paga ✓ Obrigado pela visita!");
      $("#folha-mesa").open && $("#folha-mesa").close();
      return;
    }
    salvarMesa();
    if (c.status === "recebido") aviso(`${c.garcom || "O garçom"} está trazendo a conta 🧾`);
    if (c.status === "cancelado") aviso("O pedido de conta foi cancelado. Chame o garçom se precisar.");
    redesenharMesa?.();
  }).catch(() => { delete assinaturas[c.id]; });
}

function contasMesa(linhas = estado.mesa.itens) {
  const subtotal = linhas.reduce((s, l) => s + l.valor * l.qtd, 0);
  const taxa = estado.mesa.taxa ? subtotal * 0.1 : 0;
  const total = subtotal + taxa;
  const qtd = linhas.reduce((s, l) => s + l.qtd, 0);
  return { subtotal, taxa, total, qtd, porPessoa: total / Math.max(1, estado.mesa.pessoas) };
}

function atualizarBotaoMesa() {
  const { qtd, subtotal } = contasMesa();
  $("#mesa-botao").hidden = qtd === 0;
  $("#mesa-qtd").textContent = qtd;
  $("#mesa-total").textContent = dinheiro(subtotal);
}

/* ================= Utilidades de interface ================= */

let tempoAviso;
function aviso(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visivel");
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => t.classList.remove("visivel"), 2200);
}

function abrirFolha(dialogo) {
  if (!dialogo.open) dialogo.showModal();
}

// Fecha a folha ao tocar fora dela
document.querySelectorAll("dialog.folha").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
});

// Foto que não carrega vira uma arte com o ícone da categoria
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.icone) return;
  const reserva = document.createElement("div");
  reserva.className = "foto-reserva";
  reserva.textContent = img.dataset.icone;
  reserva.setAttribute("role", "img");
  reserva.setAttribute("aria-label", img.alt);
  img.replaceWith(reserva);
}, true);

function foto(item, { lazy = true } = {}) {
  const icone = estado.categoriasPorId[item.categoria]?.icone || "🍽️";
  return `<img src="${esc(item.foto)}" alt="${esc(item.nome)}" data-icone="${esc(icone)}" ${lazy ? 'loading="lazy"' : ""} decoding="async">`;
}

function selos(item) {
  if (!item.selos.length) return "";
  return `<div class="selos">${item.selos
    .filter((s) => SELOS[s])
    .map((s) => `<span class="selo">${SELOS[s].icone} ${SELOS[s].texto}</span>`)
    .join("")}</div>`;
}

function precosHTML(item) {
  const precos = precosValidos(item);
  if (!precos.length) return `<span class="preco preco--consulte">Consulte</span>`;
  return `<div class="precos">${precos
    .map((p) => `<span class="preco">${precos.length > 1 || p.rotulo ? `<span class="preco__rotulo">${esc(p.rotulo)}</span>` : ""}<span class="preco__valor">${dinheiro(p.valor)}</span></span>`)
    .join("")}</div>`;
}

function precoCurto(item) {
  const precos = precosValidos(item);
  if (!precos.length) return "Consulte";
  if (precos.length === 1) return `${dinheiro(precos[0].valor)} <small>· ${esc(precos[0].rotulo)}</small>`;
  const menor = Math.min(...precos.map((p) => Number(p.valor)));
  return `<small>a partir de</small> ${dinheiro(menor)}`;
}

/* ================= Renderização ================= */

function hojeEDomingo() {
  return new Date().getDay() === 0;
}

function categoriasVisiveis() {
  const { categorias, itens } = estado.dados;
  let lista = categorias.filter((c) => c.ativo && itens.some((i) => i.categoria === c.id));
  if (hojeEDomingo()) {
    // No domingo, o especial do dia sobe para o topo
    lista = [...lista.filter((c) => c.dia_semana === 0), ...lista.filter((c) => c.dia_semana !== 0)];
  }
  return lista;
}

function cardGrande(item) {
  const esgotado = !item.disponivel;
  const umPreco = precosValidos(item).length === 1;
  return `
    <article class="card ${esgotado ? "card--esgotado" : ""}">
      <button class="card__abrir" data-abrir="${esc(item.id)}" aria-label="Ver ${esc(item.nome)}">
        <div class="card__foto">${foto(item)}${selos(item)}${esgotado ? '<div class="esgotado">Esgotado hoje</div>' : ""}</div>
      </button>
      <div class="card__corpo">
        <h3 class="card__nome">${esc(item.nome)}</h3>
        ${item.descricao ? `<p class="card__desc">${esc(item.descricao)}</p>` : ""}
        <div class="card__rodape">
          ${precosHTML(item)}
          ${!esgotado && precosValidos(item).length ? `<button class="mais" data-${umPreco ? "rapido" : "abrir"}="${esc(item.id)}" aria-label="Adicionar ${esc(item.nome)} à mesa">+</button>` : ""}
        </div>
      </div>
    </article>`;
}

function linhaCompacta(item) {
  const esgotado = !item.disponivel;
  const umPreco = precosValidos(item).length === 1;
  const selo = item.selos.find((s) => SELOS[s]);
  return `
    <article class="linha ${esgotado ? "linha--esgotado" : ""}">
      <button class="linha__abrir" data-abrir="${esc(item.id)}">
        <div class="linha__foto">${foto(item)}</div>
        <div class="linha__info">
          <h3 class="linha__nome">${esc(item.nome)}</h3>
          ${selo ? `<span class="linha__selo">${SELOS[selo].icone} ${SELOS[selo].texto}</span>` : item.descricao ? `<p class="linha__desc">${esc(item.descricao)}</p>` : ""}
          <div class="linha__preco">${esgotado ? "Esgotado hoje" : precoCurto(item)}</div>
        </div>
      </button>
      ${!esgotado && precosValidos(item).length ? `<button class="mais" data-${umPreco ? "rapido" : "abrir"}="${esc(item.id)}" aria-label="Adicionar ${esc(item.nome)} à mesa">+</button>` : ""}
    </article>`;
}

function secao(categoria, itens) {
  const compacta = categoria.layout === "compacto";
  const desc = categoria.dia_semana === 0 && !hojeEDomingo() ? "Servido só aos domingos" : categoria.descricao;
  return `
    <section class="secao" id="cat-${esc(categoria.id)}" data-categoria="${esc(categoria.id)}">
      <div class="secao__cabeca">
        <h2 class="secao__titulo">${esc(categoria.nome)}</h2>
        ${desc ? `<p class="secao__desc">${esc(desc)}</p>` : ""}
      </div>
      <div class="${compacta ? "lista" : "grade"}">
        ${itens.map(compacta ? linhaCompacta : cardGrande).join("")}
      </div>
    </section>`;
}

/* ================= Movimento ================= */

// Quem pediu ao celular para reduzir movimento não vê voo, camadas nem itens surgindo.
const menosMovimento = matchMedia("(prefers-reduced-motion: reduce)");

/** 2. Capa em camadas: ao rolar, madeira, onda e logo andam em velocidades diferentes. */
function capaEmCamadas() {
  const capa = $(".capa");
  if (!capa || menosMovimento.matches) return;
  const madeira = $(".capa__madeira"), onda = $(".capa__onda"), conteudo = $(".capa__conteudo");
  let quadro = 0, ultimo = -1;
  const mover = () => {
    quadro = 0;
    const altura = capa.offsetHeight;
    const y = Math.min(Math.max(window.scrollY, 0), altura);
    if (y === ultimo) return;
    ultimo = y;
    madeira.style.transform = `translate3d(0, ${y * 0.45}px, 0)`;
    onda.style.transform = `translate3d(${-y * 0.3}px, 0, 0)`;
    conteudo.style.transform = `translate3d(0, ${y * 0.3}px, 0)`;
    conteudo.style.opacity = String(Math.max(0, 1 - y / (altura * 1.1)));
  };
  addEventListener("scroll", () => { if (!quadro) quadro = requestAnimationFrame(mover); }, { passive: true });
  mover();
}

/** 3 e 4. Cards, linhas e títulos das categorias surgem quando entram na tela. */
let revelador;
function observarRevelar() {
  if (menosMovimento.matches || !("IntersectionObserver" in window)) return;
  revelador?.disconnect();
  revelador = new IntersectionObserver((entradas) => {
    let n = 0;
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      revelador.unobserve(el);
      const atraso = Math.min(n++, 5) * 70; // os que chegam juntos entram um depois do outro
      el.style.setProperty("--atraso", `${atraso}ms`);
      el.classList.add("visivel");
      // depois de aparecer, volta ao estilo normal (hover, toque etc.)
      setTimeout(() => { el.classList.remove("revelar", "visivel"); el.style.removeProperty("--atraso"); }, 800 + atraso);
    }
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.1 });
  document.querySelectorAll(".card, .linha, .secao__cabeca, .lugar__titulo, .lugar__frase").forEach((el) => {
    if (el.dataset.revelado) return;
    el.dataset.revelado = "1";
    el.classList.add("revelar");
  });
  document.querySelectorAll(".revelar").forEach((el) => revelador.observe(el));
}

/** 5. A foto do prato voa até o botão "Minha mesa" e o número "pega" ela. */
function voarParaMesa(img) {
  if (!img || menosMovimento.matches || !img.naturalWidth) return;
  const de = img.getBoundingClientRect();
  if (!de.width || de.bottom < 0 || de.top > innerHeight) return;
  const botao = $("#mesa-botao"), alvo = $("#mesa-qtd");
  if (botao.hidden) return;
  // mede o destino na posição final (sem a animação de entrada do botão)
  const animacao = botao.style.animation;
  botao.style.animation = "none";
  const para = alvo.getBoundingClientRect();
  botao.style.animation = animacao;
  const voo = document.createElement("img");
  voo.src = img.currentSrc || img.src;
  voo.alt = "";
  voo.className = "voo";
  Object.assign(voo.style, { left: `${de.left}px`, top: `${de.top}px`, width: `${de.width}px`, height: `${de.height}px` });
  document.body.append(voo);
  const dx = para.left + para.width / 2 - (de.left + de.width / 2);
  const dy = para.top + para.height / 2 - (de.top + de.height / 2);
  const fim = Math.max(0.06, 40 / Math.max(de.width, de.height));
  const meio = (1 + fim) / 2;
  const voando = voo.animate([
    { transform: "translate(0, 0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 80}px) scale(${meio})`, opacity: 1, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(${fim})`, opacity: 0.7, borderRadius: "50%" },
  ], { duration: 720, easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
  voando.onfinish = voando.oncancel = () => {
    voo.remove();
    alvo.classList.remove("chegou");
    void alvo.offsetWidth;
    alvo.classList.add("chegou");
    navigator.vibrate?.(12);
  };
}

/**
 * Carrossel com foco no meio (destaques e fotos do lugar): a foto mais perto do meio
 * fica nítida e maior; as das laterais ficam desfocadas. Tocar numa foto lateral traz
 * ela para o meio. "pontos" é a fileira de pontinhos que mostra qual está em foco.
 */
function ativarCarrossel(trilho, caixaPontos) {
  if (!trilho) return;
  const cards = [...trilho.children];
  const pontos = caixaPontos ? [...caixaPontos.children] : [];
  let quadro = 0;
  const marcar = () => {
    quadro = 0;
    const meio = trilho.scrollLeft + trilho.clientWidth / 2;
    let foco = 0, menor = Infinity;
    cards.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - meio);
      if (d < menor) { menor = d; foco = i; }
    });
    cards.forEach((c, i) => c.classList.toggle("em-foco", i === foco));
    pontos.forEach((p, i) => p.classList.toggle("ativo", i === foco));
  };
  const centralizar = (card, suave = true) => trilho.scrollTo({
    left: card.offsetLeft + card.offsetWidth / 2 - trilho.clientWidth / 2,
    behavior: suave ? "smooth" : "auto",
  });
  trilho.addEventListener("scroll", () => { if (!quadro) quadro = requestAnimationFrame(marcar); }, { passive: true });
  // Foto lateral: o toque só traz para o meio (não abre o item)
  trilho.addEventListener("click", (e) => {
    const card = cards.find((c) => c.contains(e.target));
    if (card && !card.classList.contains("em-foco")) {
      e.preventDefault();
      e.stopPropagation();
      centralizar(card);
    }
  }, true);
  // Começa com a 2ª foto no meio, para já aparecerem as três
  if (cards.length >= 3) centralizar(cards[1], false);
  marcar();
}

function renderizar() {
  const { itens } = estado.dados;
  const main = $("#cardapio");

  if (estado.busca) {
    const termo = normalizar(estado.busca);
    const achados = itens.filter((i) => {
      const cat = estado.categoriasPorId[i.categoria];
      return cat?.ativo && normalizar(`${i.nome} ${i.descricao} ${cat.nome}`).includes(termo);
    });
    main.innerHTML = achados.length
      ? secao({ id: "busca", nome: `Resultados (${achados.length})`, descricao: `para “${estado.busca}”`, layout: "compacto" }, achados)
      : `<p class="vazio">Nada encontrado para “${esc(estado.busca)}”.</p>`;
    return;
  }

  const categorias = categoriasVisiveis();
  let html = "";

  const especial = categorias.find((c) => c.dia_semana === 0);
  if (especial && hojeEDomingo()) {
    html += `<a class="faixa-domingo" href="#cat-${esc(especial.id)}">
      <span class="faixa-domingo__icone">☀️</span>
      <span><strong>Hoje é domingo!</strong><span>Rabada, carreteiro e a galinha com polenta estão saindo.</span></span>
    </a>`;
  }

  const destaques = itens.filter((i) => i.destaque && i.disponivel && estado.categoriasPorId[i.categoria]?.ativo);
  if (destaques.length) {
    html += `<section class="destaques" aria-label="Destaques da casa">
      <h2 class="destaques__titulo">Os queridinhos da casa</h2>
      <div class="carrossel">${destaques
        .map((i) => `<button class="destaque" data-abrir="${esc(i.id)}">
            ${foto(i, { lazy: false })}${selos(i)}
            <span class="destaque__info"><span class="destaque__nome">${esc(i.nome)}</span><span class="destaque__preco">${precoCurto(i)}</span></span>
          </button>`)
        .join("")}</div>
      ${destaques.length > 1 ? `<div class="carrossel__pontos" aria-hidden="true">${destaques.map(() => "<span></span>").join("")}</div>` : ""}
    </section>`;
  }

  html += categorias.map((c) => secao(c, itens.filter((i) => i.categoria === c.id))).join("");
  main.innerHTML = html;
  ativarCarrossel($(".destaques .carrossel"), $(".destaques .carrossel__pontos"));
  observarRevelar();
  observarSecoes();
}

function renderizarAbas() {
  const abas = $("#abas");
  abas.innerHTML = categoriasVisiveis()
    .map((c) => `<button class="aba" data-ir="${esc(c.id)}">${c.icone ? `<span aria-hidden="true">${esc(c.icone)}</span>` : ""}${esc(c.nome)}</button>`)
    .join("");
}

let observador;
function observarSecoes() {
  observador?.disconnect();
  observador = new IntersectionObserver((entradas) => {
    const visivel = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (visivel) marcarAba(visivel.target.dataset.categoria);
  }, { rootMargin: "-80px 0px -65% 0px" });
  document.querySelectorAll(".secao[data-categoria]").forEach((s) => observador.observe(s));
}

function marcarAba(id) {
  document.querySelectorAll(".aba").forEach((a) => {
    const ativa = a.dataset.ir === id;
    a.classList.toggle("ativa", ativa);
    if (ativa) {
      const lista = $("#abas");
      lista.scrollTo({ left: a.offsetLeft - lista.clientWidth / 2 + a.clientWidth / 2, behavior: "smooth" });
    }
  });
}

/* ================= Folha do item ================= */

function abrirItem(id) {
  const item = estado.itensPorId[id];
  if (!item) return;
  const precos = precosValidos(item);
  const d = $("#folha-item");
  let qtd = 1;

  d.innerHTML = `
    <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
    <div class="item-foto">${foto(item, { lazy: false })}${selos(item)}</div>
    <div class="folha__corpo">
      <h2 class="folha__titulo" id="item-nome">${esc(item.nome)}</h2>
      <p class="folha__desc">${esc(item.descricao)}</p>
      ${!item.disponivel ? `<p class="aviso-info">Este item está esgotado hoje. Pergunte ao garçom pelas sugestões do dia.</p>`
        : !precos.length ? `<p class="aviso-info">Preço sob consulta. Fale com o garçom.</p>`
        : `<div class="opcoes" role="radiogroup" aria-label="Tamanho">
            ${precos.map((p, i) => `
              <label class="opcao">
                <input type="radio" name="tamanho" value="${i}" ${i === 0 ? "checked" : ""}>
                <span>${esc(p.rotulo || "Preço")}</span><strong>${dinheiro(p.valor)}</strong>
              </label>`).join("")}
          </div>
          <div class="adicionar">
            <div class="contador">
              <button type="button" data-qtd="-1" aria-label="Diminuir">−</button>
              <output aria-live="polite">1</output>
              <button type="button" data-qtd="1" aria-label="Aumentar">+</button>
            </div>
            <button class="botao" data-adicionar>Adicionar · <span data-valor></span></button>
          </div>`}
    </div>`;

  const atualizar = () => {
    const sel = d.querySelector('input[name="tamanho"]:checked');
    if (!sel) return;
    d.querySelector("output").textContent = qtd;
    d.querySelector("[data-valor]").textContent = dinheiro(precos[sel.value].valor * qtd);
  };
  d.onchange = atualizar;
  d.onclick = (e) => {
    if (e.target === d || e.target.closest("[data-fechar]")) return d.close();
    const botaoQtd = e.target.closest("[data-qtd]");
    if (botaoQtd) { qtd = Math.max(1, Math.min(50, qtd + Number(botaoQtd.dataset.qtd))); atualizar(); }
    if (e.target.closest("[data-adicionar]")) {
      const sel = d.querySelector('input[name="tamanho"]:checked');
      adicionarNaMesa(item, precos[sel.value], qtd);
      voarParaMesa(d.querySelector(".item-foto img"));
      d.close();
    }
  };
  atualizar();
  abrirFolha(d);
}

/* ================= Folha da mesa ================= */

let redesenharMesa = null;

function linhaMesa(l, i, editavel) {
  const icone = estado.categoriasPorId[estado.itensPorId[l.id]?.categoria]?.icone || "🍽️";
  return `
    <li class="mesa-item">
      <img src="${esc(estado.itensPorId[l.id]?.foto || l.foto)}" alt="" loading="lazy" data-icone="${esc(icone)}">
      <div class="mesa-item__info">
        <p class="mesa-item__nome">${editavel ? "" : `<b>${l.qtd}×</b> `}${esc(l.nome)}</p>
        <p class="mesa-item__sub">${esc(l.rotulo)} · ${dinheiro(l.valor)}</p>
      </div>
      ${editavel ? `
      <div class="contador">
        <button data-linha="${i}" data-delta="-1" aria-label="Diminuir ${esc(l.nome)}">−</button>
        <output>${l.qtd}</output>
        <button data-linha="${i}" data-delta="1" aria-label="Aumentar ${esc(l.nome)}">+</button>
      </div>` : ""}
    </li>`;
}

function textoStatus(p) {
  if (p.status === "recebido" && p.garcom) return `${p.garcom} recebeu · a caminho`;
  return STATUS[p.status] || p.status;
}

function abrirMesa() {
  const d = $("#folha-mesa");
  const restaurante = estado.dados.restaurante;
  const podeEnviar = modoPedidos !== "whatsapp" || !!(restaurante.whatsapp || "").replace(/\D/g, "");
  let etapa = "lista";

  const desenhar = () => {
    const linhas = estado.mesa.itens;
    if (!linhas.length) { d.close(); return; }
    const pendentes = linhas.map((l, i) => [l, i]).filter(([l]) => !l.pedido);
    const numero = estado.mesa.numero;

    if (etapa === "confirmar" && pendentes.length) {
      const { subtotal } = contasMesa(pendentes.map(([l]) => l));
      d.innerHTML = `
        <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
        <div class="folha__corpo">
          <h2 class="folha__titulo" id="mesa-titulo">Confirmar pedido</h2>
          <p class="folha__desc">${modoPedidos === "whatsapp" ? "O pedido abre no WhatsApp do restaurante. É só tocar em enviar." : "O pedido vai direto para o celular dos garçons."}</p>
          <label class="campo-mesa">Número da mesa
            <input type="number" inputmode="numeric" min="1" max="300" data-numero value="${numero || ""}" placeholder="Ex.: 12" required>
          </label>
          <ul class="confirmar-lista">
            ${pendentes.map(([l]) => `<li><b>${l.qtd}×</b> <span>${esc(l.nome)} <small>${esc(l.rotulo)}</small></span> <span>${dinheiro(l.valor * l.qtd)}</span></li>`).join("")}
          </ul>
          <label class="campo-obs">Observação (opcional)
            <textarea data-obs maxlength="200" rows="2" placeholder="Ex.: picanha ao ponto, sem cebola"></textarea>
          </label>
          <div class="resumo__linha resumo__linha--total confirmar-total"><span>Este pedido</span><span>${dinheiro(subtotal)}</span></div>
          <div class="mesa-acoes">
            <button class="botao" data-confirmar>${modoPedidos === "whatsapp" ? "Enviar pelo WhatsApp" : "Enviar para o garçom"}</button>
            <button class="botao botao--claro" data-voltar>Voltar</button>
          </div>
        </div>`;
      return;
    }
    if (etapa === "conta" && podePedirConta()) {
      const conta = linhasDaConta();
      const { subtotal, taxa, total, porPessoa } = contasMesa(conta);
      d.innerHTML = `
        <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
        <div class="folha__corpo">
          <h2 class="folha__titulo" id="mesa-titulo">Pedir a conta</h2>
          <p class="folha__desc">${modoPedidos === "whatsapp" ? "O pedido de conta abre no WhatsApp do restaurante." : "O garçom recebe na hora e traz a conta até a mesa."}</p>
          <ul class="confirmar-lista">
            ${conta.map((l) => `<li><b>${l.qtd}×</b> <span>${esc(l.nome)} <small>${esc(l.rotulo)}</small></span> <span>${dinheiro(l.valor * l.qtd)}</span></li>`).join("")}
          </ul>
          <div class="resumo">
            <div class="resumo__linha"><span>Subtotal</span><span>${dinheiro(subtotal)}</span></div>
            <div class="resumo__linha">
              <label><input type="checkbox" data-taxa ${estado.mesa.taxa ? "checked" : ""}> Serviço (10%)</label>
              <span>${dinheiro(taxa)}</span>
            </div>
            <div class="resumo__linha resumo__linha--total"><span>Total</span><span>${dinheiro(total)}</span></div>
            <div class="resumo__linha">
              <span class="dividir">Dividir por
                <span class="contador">
                  <button data-pessoas="-1" aria-label="Menos pessoas">−</button>
                  <output>${estado.mesa.pessoas}</output>
                  <button data-pessoas="1" aria-label="Mais pessoas">+</button>
                </span>
              </span>
              <strong>${estado.mesa.pessoas > 1 ? `${dinheiro(porPessoa)} cada` : ""}</strong>
            </div>
          </div>
          <fieldset class="formas">
            <legend>Como vai pagar?</legend>
            ${FORMAS.map((f, i) => `<label class="forma"><input type="radio" name="forma" value="${f}" ${(estado.mesa.forma || FORMAS[0]) === f ? "checked" : ""}><span>${f}</span></label>`).join("")}
          </fieldset>
          <div class="mesa-acoes">
            <button class="botao" data-confirmar-conta>${modoPedidos === "whatsapp" ? "Pedir a conta pelo WhatsApp" : "Pedir a conta ao garçom"}</button>
            <button class="botao botao--claro" data-voltar>Voltar</button>
          </div>
        </div>`;
      return;
    }
    etapa = "lista";

    const { subtotal, taxa, total, porPessoa } = contasMesa();
    const enviados = estado.mesa.pedidos
      .map((p) => ({ p, itens: linhas.filter((l) => l.pedido === p.id) }))
      .filter((g) => g.itens.length);
    d.innerHTML = `
      <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
      <div class="folha__corpo">
        <h2 class="folha__titulo" id="mesa-titulo">${numero ? `Mesa ${numero}` : "Minha mesa"}</h2>
        <p class="folha__desc">${pendentes.length ? "Confira o pedido e envie para o garçom." : "Acompanhe seus pedidos e o total da mesa."}</p>
        ${pendentes.length ? `
          <h3 class="mesa-grupo">Para pedir</h3>
          <ul class="mesa-lista">${pendentes.map(([l, i]) => linhaMesa(l, i, true)).join("")}</ul>` : ""}
        ${enviados.length ? `
          <h3 class="mesa-grupo">Já pedido</h3>
          ${enviados.map(({ p, itens }) => `
            <div class="pedido-enviado">
              <p class="status status--${esc(p.status)}">${esc(textoStatus(p))}<small>${new Date(p.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></p>
              <ul class="mesa-lista">${itens.map((l) => linhaMesa(l, 0, false)).join("")}</ul>
            </div>`).join("")}` : ""}
        ${estado.mesa.conta && estado.mesa.conta.status !== "pago" ? `
          <div class="pedido-enviado conta-status">
            <p class="status status--${esc(estado.mesa.conta.status)}">🧾 ${esc(textoConta(estado.mesa.conta))}<small>${new Date(estado.mesa.conta.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></p>
          </div>` : ""}
        <div class="resumo">
          <div class="resumo__linha"><span>Subtotal da mesa</span><span>${dinheiro(subtotal)}</span></div>
          <div class="resumo__linha">
            <label><input type="checkbox" data-taxa ${estado.mesa.taxa ? "checked" : ""}> Serviço (10%)</label>
            <span>${dinheiro(taxa)}</span>
          </div>
          <div class="resumo__linha resumo__linha--total"><span>Total</span><span>${dinheiro(total)}</span></div>
          <div class="resumo__linha">
            <span class="dividir">Dividir por
              <span class="contador">
                <button data-pessoas="-1" aria-label="Menos pessoas">−</button>
                <output>${estado.mesa.pessoas}</output>
                <button data-pessoas="1" aria-label="Mais pessoas">+</button>
              </span>
            </span>
            <strong>${estado.mesa.pessoas > 1 ? `${dinheiro(porPessoa)} cada` : ""}</strong>
          </div>
        </div>
        <div class="mesa-acoes">
          ${pendentes.length && podeEnviar ? `<button class="botao" data-enviar>${modoPedidos === "whatsapp" ? "Enviar pedido pelo WhatsApp" : "Enviar pedido ao garçom"}</button>` : ""}
          ${pendentes.length ? `<button class="botao ${podeEnviar ? "botao--claro" : ""}" data-garcom>Mostrar na tela ao garçom</button>` : ""}
          ${podePedirConta() ? `<button class="botao botao--escuro" data-pedir-conta>🧾 Pedir a conta</button>` : ""}
          <button class="link limpar" data-limpar>Limpar mesa</button>
        </div>
        <p class="mesa-nota">${modoPedidos === "whatsapp" ? "O total é uma estimativa. A conta oficial é fechada com o garçom." : "O pedido chega na hora para os garçons. O total é uma estimativa; a conta oficial é fechada com o garçom."}</p>
      </div>`;
  };

  async function enviar(botao) {
    const campo = d.querySelector("[data-numero]");
    const numero = parseInt(campo.value, 10);
    if (!(numero >= 1 && numero <= 300)) { campo.focus(); aviso("Informe o número da mesa"); return; }
    estado.mesa.numero = numero;
    const pendentes = estado.mesa.itens.filter((l) => !l.pedido);
    const pedido = {
      mesa: numero,
      itens: pendentes.map((l) => ({ id: l.id, nome: l.nome, rotulo: l.rotulo, qtd: l.qtd, valor: l.valor })),
      obs: d.querySelector("[data-obs]").value.trim().slice(0, 200),
      total: contasMesa(pendentes).subtotal,
    };
    let id, status;
    if (modoPedidos === "whatsapp") {
      window.open(linkWhatsApp(estado.dados.restaurante.whatsapp, pedido, dinheiro), "_blank");
      id = `wa-${Date.now()}`;
      status = "whatsapp";
    } else {
      botao.disabled = true;
      botao.textContent = "Enviando…";
      try {
        id = await pedidos.enviar(pedido);
        status = "novo";
      } catch (erro) {
        console.error(erro);
        botao.disabled = false;
        botao.textContent = "Tentar de novo";
        aviso("Não foi possível enviar. Verifique a internet ou chame o garçom.");
        return;
      }
    }
    pendentes.forEach((l) => (l.pedido = id));
    const p = { id, status, garcom: "", hora: Date.now() };
    estado.mesa.pedidos.unshift(p);
    salvarMesa();
    acompanharPedido(p);
    etapa = "lista";
    desenhar();
    d.querySelector(".folha__corpo")?.scrollIntoView({ block: "start" });
    aviso(modoPedidos === "whatsapp" ? "Pedido pronto no WhatsApp" : "Pedido enviado! ✓");
  }

  async function enviarConta(botao) {
    const forma = d.querySelector('[name="forma"]:checked')?.value || FORMAS[0];
    estado.mesa.forma = forma;
    const conta = linhasDaConta();
    const { total, porPessoa } = contasMesa(conta);
    const pessoas = estado.mesa.pessoas;
    const obs = [
      `Pagamento: ${forma}`,
      pessoas > 1 ? `dividir por ${pessoas} (${dinheiro(porPessoa)} cada)` : "",
      estado.mesa.taxa ? "com 10%" : "sem 10%",
    ].filter(Boolean).join(" · ");
    const pedido = {
      tipo: "conta",
      mesa: estado.mesa.numero || 0,
      itens: conta.map((l) => ({ id: l.id, nome: l.nome, rotulo: l.rotulo, qtd: l.qtd, valor: l.valor })),
      obs,
      total,
    };
    if (!(pedido.mesa >= 1)) { aviso("Abra o cardápio pelo QR code da mesa ou chame o garçom"); return; }
    let id, status;
    if (modoPedidos === "whatsapp") {
      window.open(linkWhatsApp(estado.dados.restaurante.whatsapp, pedido, dinheiro), "_blank");
      id = `wa-${Date.now()}`;
      status = "whatsapp";
    } else {
      botao.disabled = true;
      botao.textContent = "Enviando…";
      try {
        id = await pedidos.enviar(pedido);
        status = "novo";
      } catch (erro) {
        console.error(erro);
        botao.disabled = false;
        botao.textContent = "Tentar de novo";
        aviso("Não foi possível pedir a conta. Verifique a internet ou chame o garçom.");
        return;
      }
    }
    estado.mesa.conta = { id, status, garcom: "", hora: Date.now(), total };
    salvarMesa();
    acompanharConta(estado.mesa.conta);
    etapa = "lista";
    desenhar();
    aviso(modoPedidos === "whatsapp" ? "Pedido de conta pronto no WhatsApp" : "Conta pedida! O garçom já foi avisado ✓");
  }

  d.onclick = (e) => {
    if (e.target === d || e.target.closest("[data-fechar]")) return d.close();
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.linha !== undefined) {
      const l = estado.mesa.itens[b.dataset.linha];
      l.qtd += Number(b.dataset.delta);
      if (l.qtd <= 0) estado.mesa.itens.splice(b.dataset.linha, 1);
    } else if (b.dataset.pessoas) {
      estado.mesa.pessoas = Math.max(1, Math.min(30, estado.mesa.pessoas + Number(b.dataset.pessoas)));
    } else if (b.hasAttribute("data-limpar")) {
      if (!confirm("Limpar a mesa? Os itens e pedidos somem desta tela (o que já foi enviado continua com o garçom).")) return;
      estado.mesa.itens = [];
      estado.mesa.pedidos = [];
      estado.mesa.pessoas = 1;
      estado.mesa.inicio = null;
      estado.mesa.conta = null;
    } else if (b.hasAttribute("data-garcom")) {
      return mostrarAoGarcom();
    } else if (b.hasAttribute("data-pedir-conta")) {
      etapa = "conta";
    } else if (b.hasAttribute("data-confirmar-conta")) {
      return enviarConta(b);
    } else if (b.hasAttribute("data-enviar")) {
      etapa = "confirmar";
    } else if (b.hasAttribute("data-voltar")) {
      etapa = "lista";
    } else if (b.hasAttribute("data-confirmar")) {
      return enviar(b);
    } else return;
    salvarMesa();
    desenhar();
  };
  d.onchange = (e) => {
    if (e.target.matches("[data-taxa]")) { estado.mesa.taxa = e.target.checked; salvarMesa(); desenhar(); }
  };
  d.onclose = () => { redesenharMesa = null; };
  redesenharMesa = () => { if (etapa === "lista") desenhar(); };
  desenhar();
  abrirFolha(d);
}

function mostrarAoGarcom() {
  const d = $("#tela-garcom");
  const pendentes = estado.mesa.itens.filter((l) => !l.pedido);
  const linhas = pendentes.length ? pendentes : estado.mesa.itens;
  const { total } = contasMesa(linhas);
  d.innerHTML = `
    <h2>Pedido${estado.mesa.numero ? ` · Mesa ${estado.mesa.numero}` : ""}</h2>
    <p>Mostre esta tela ao garçom.</p>
    <ul>${linhas.map((l) => `<li><b>${l.qtd}×</b><span>${esc(l.nome)}<small>${esc(l.rotulo)}</small></span></li>`).join("")}</ul>
    <div class="garcom__total">Total estimado: ${dinheiro(total)}</div>
    <button class="botao" data-voltar style="width:100%">Voltar ao cardápio</button>`;
  d.onclick = (e) => { if (e.target.closest("[data-voltar]")) d.close(); };
  $("#folha-mesa").close();
  d.showModal();
}

/* ================= Créditos ================= */

async function abrirCreditos() {
  const d = $("#folha-creditos");
  let creditos = {};
  try { creditos = await (await fetch("data/creditos.json")).json(); } catch {}
  const lista = estado.dados.itens
    .filter((i) => creditos[i.id] && i.foto.endsWith(`${i.id}.webp`))
    .map((i) => {
      const c = creditos[i.id];
      return `<li><b>${esc(i.nome)}</b>: <a href="${esc(c.pagina)}" target="_blank" rel="noopener">${esc(c.titulo.replace(/^File:/, ""))}</a>${c.autor ? `, por ${esc(c.autor)}` : ""} (${esc(c.licenca)})</li>`;
    });
  d.innerHTML = `
    <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
    <div class="folha__corpo">
      <h2 class="folha__titulo">Créditos das fotos</h2>
      <p class="folha__desc">As fotos são ilustrativas, do Wikimedia Commons, sob licenças livres.</p>
      ${lista.length ? `<ol class="creditos">${lista.join("")}</ol>` : "<p>Todas as fotos são da casa.</p>"}
    </div>`;
  d.onclick = (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); };
  abrirFolha(d);
}

/* ================= Eventos ================= */

document.addEventListener("click", (e) => {
  const abrir = e.target.closest("[data-abrir]");
  if (abrir && !abrir.closest("dialog")) return abrirItem(abrir.dataset.abrir);
  const rapido = e.target.closest("[data-rapido]");
  if (rapido) {
    const item = estado.itensPorId[rapido.dataset.rapido];
    adicionarNaMesa(item, precosValidos(item)[0]);
    return voarParaMesa(rapido.closest(".card, .linha")?.querySelector("img"));
  }
  const ir = e.target.closest("[data-ir]");
  if (ir) {
    $(`#cat-${CSS.escape(ir.dataset.ir)}`)?.scrollIntoView({ behavior: "smooth" });
    marcarAba(ir.dataset.ir);
  }
});

$("#mesa-botao").addEventListener("click", abrirMesa);
$("#abrir-creditos").addEventListener("click", abrirCreditos);

$("#abrir-busca").addEventListener("click", () => {
  $("#busca").hidden = false;
  $("#campo-busca").focus();
});
$("#fechar-busca").addEventListener("click", () => {
  $("#busca").hidden = true;
  $("#campo-busca").value = "";
  estado.busca = "";
  renderizar();
});
let tempoBusca;
$("#campo-busca").addEventListener("input", (e) => {
  clearTimeout(tempoBusca);
  tempoBusca = setTimeout(() => {
    estado.busca = e.target.value.trim();
    renderizar();
    window.scrollTo({ top: $("#cardapio").offsetTop - 130, behavior: "smooth" });
  }, 150);
});

/* ================= Início ================= */

async function iniciar() {
  try {
    estado.dados = await fonte.carregar();
  } catch (erro) {
    $("#cardapio").innerHTML = `<p class="vazio">Não foi possível carregar o cardápio. Tente de novo em instantes.</p>`;
    console.error(erro);
    return;
  }
  const { restaurante, categorias, itens } = estado.dados;
  categorias.forEach((c) => (estado.categoriasPorId[c.id] = c));
  itens.forEach((i) => (estado.itensPorId[i.id] = i));

  if (restaurante.instagram) $("#link-instagram").href = `https://instagram.com/${restaurante.instagram.replace(/^@/, "")}`;
  else $("#link-instagram").hidden = true;
  if (restaurante.whatsapp) {
    const w = $("#link-whatsapp");
    const n = restaurante.whatsapp.replace(/\D/g, "");
    w.href = `https://wa.me/${n.startsWith("55") ? n : "55" + n}`;
    w.hidden = false;
  }
  const mapa = /^https:\/\//.test(restaurante.mapa || "") ? restaurante.mapa : "";
  if (mapa) { $("#link-mapa").href = mapa; $("#link-mapa").hidden = false; }
  const fone = (restaurante.whatsapp || "").replace(/\D/g, "");
  $("#rodape-info").innerHTML = [
    restaurante.horario && `<p><strong>Funcionamento</strong><br>${esc(restaurante.horario).replace(/ · /g, "<br>")}</p>`,
    restaurante.endereco && `<p>📍 ${mapa ? `<a href="${esc(mapa)}" target="_blank" rel="noopener">${esc(restaurante.endereco)} · Como chegar</a>` : esc(restaurante.endereco)}</p>`,
    fone && `<p>WhatsApp: <a href="https://wa.me/${fone.startsWith("55") ? fone : "55" + fone}" target="_blank" rel="noopener">${esc(restaurante.whatsapp)}</a></p>`,
  ].filter(Boolean).join("");
  if (restaurante.aviso !== undefined) $("#aviso-imagens").textContent = restaurante.aviso ? `${restaurante.aviso}.` : "";

  renderizarAbas();
  renderizar();
  atualizarBotaoMesa();

  // Mantém os itens da mesa com nome/preço atualizados e remove os que saíram do cardápio
  estado.mesa.itens = estado.mesa.itens.filter((l) => l.pedido || estado.itensPorId[l.id]);
  // QR code da mesa: ?mesa=12
  const numeroMesa = parseInt(new URLSearchParams(location.search).get("mesa"), 10);
  if (numeroMesa >= 1 && numeroMesa <= 300) {
    // A comanda fica guardada no celular. Se ele leu o QR de OUTRA mesa, a comanda antiga
    // (itens e pedidos daquela mesa) não vale aqui: começa uma nova, só mantendo a escolha dos 10%.
    if (estado.mesa.numero && estado.mesa.numero !== numeroMesa) {
      estado.mesa = { ...comandaVazia(), taxa: estado.mesa.taxa };
    }
    estado.mesa.numero = numeroMesa;
  }
  salvarMesa();
  estado.mesa.pedidos.forEach(acompanharPedido);
  acompanharConta(estado.mesa.conta);
}

iniciar();
capaEmCamadas();

// Fotos do lugar: mesmo carrossel, com pontinhos criados aqui (são fixas no index.html)
{
  const fotos = $(".lugar__fotos");
  if (fotos?.children.length > 1) {
    const pontos = document.createElement("div");
    pontos.className = "carrossel__pontos";
    pontos.setAttribute("aria-hidden", "true");
    pontos.innerHTML = [...fotos.children].map(() => "<span></span>").join("");
    fotos.after(pontos);
  }
  ativarCarrossel(fotos, $(".lugar .carrossel__pontos"));
}

if ("serviceWorker" in navigator && location.protocol === "https:") {
  // Quando sai uma versão nova do site, recarrega uma vez para mostrar a novidade
  const tinhaVersao = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (tinhaVersao && !recarregou) { recarregou = true; location.reload(); }
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((reg) => reg.update())
    .catch(() => {});
}
