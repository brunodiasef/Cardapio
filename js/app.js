import { fonte } from "./dados.js";
import { dinheiro, esc, normalizar, precosValidos, SELOS } from "./util.js";

const $ = (s, el = document) => el.querySelector(s);

const estado = {
  dados: null,
  categoriasPorId: {},
  itensPorId: {},
  busca: "",
  mesa: carregarMesa(),
};

/* ================= Mesa (comanda pessoal) ================= */

function carregarMesa() {
  try {
    const m = JSON.parse(localStorage.getItem("cardapio:mesa"));
    if (m && Array.isArray(m.itens)) return { taxa: true, pessoas: 1, ...m };
  } catch {}
  return { itens: [], taxa: true, pessoas: 1 };
}

function salvarMesa() {
  localStorage.setItem("cardapio:mesa", JSON.stringify(estado.mesa));
  atualizarBotaoMesa();
}

function adicionarNaMesa(item, preco, qtd = 1) {
  const chave = `${item.id}|${preco.rotulo}`;
  const existente = estado.mesa.itens.find((l) => l.chave === chave);
  if (existente) existente.qtd += qtd;
  else estado.mesa.itens.push({ chave, id: item.id, nome: item.nome, rotulo: preco.rotulo, valor: Number(preco.valor), foto: item.foto, qtd });
  salvarMesa();
  const botao = $("#mesa-botao");
  botao.classList.remove("pulo"); void botao.offsetWidth; botao.classList.add("pulo");
  aviso(`${qtd}× ${item.nome} na sua mesa`);
}

function contasMesa() {
  const subtotal = estado.mesa.itens.reduce((s, l) => s + l.valor * l.qtd, 0);
  const taxa = estado.mesa.taxa ? subtotal * 0.1 : 0;
  const total = subtotal + taxa;
  const qtd = estado.mesa.itens.reduce((s, l) => s + l.qtd, 0);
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
    </section>`;
  }

  html += categorias.map((c) => secao(c, itens.filter((i) => i.categoria === c.id))).join("");
  main.innerHTML = html;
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
      d.close();
    }
  };
  atualizar();
  abrirFolha(d);
}

/* ================= Folha da mesa ================= */

function abrirMesa() {
  const d = $("#folha-mesa");
  const desenhar = () => {
    const { subtotal, taxa, total, porPessoa } = contasMesa();
    const linhas = estado.mesa.itens;
    if (!linhas.length) { d.close(); return; }
    d.innerHTML = `
      <button class="folha__fechar" data-fechar aria-label="Fechar">✕</button>
      <div class="folha__corpo">
        <h2 class="folha__titulo" id="mesa-titulo">Minha mesa</h2>
        <p class="folha__desc">Monte o pedido e veja quanto vai dar antes de chamar o garçom.</p>
        <ul class="mesa-lista">
          ${linhas.map((l, i) => `
            <li class="mesa-item">
              <img src="${esc(l.foto)}" alt="" loading="lazy" data-icone="${esc(estado.categoriasPorId[estado.itensPorId[l.id]?.categoria]?.icone || "🍽️")}">
              <div class="mesa-item__info">
                <p class="mesa-item__nome">${esc(l.nome)}</p>
                <p class="mesa-item__sub">${esc(l.rotulo)} · ${dinheiro(l.valor)}</p>
              </div>
              <div class="contador">
                <button data-linha="${i}" data-delta="-1" aria-label="Diminuir ${esc(l.nome)}">−</button>
                <output>${l.qtd}</output>
                <button data-linha="${i}" data-delta="1" aria-label="Aumentar ${esc(l.nome)}">+</button>
              </div>
            </li>`).join("")}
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
        <div class="mesa-acoes">
          <button class="botao" data-garcom>Mostrar pedido ao garçom</button>
          <button class="botao botao--claro" data-limpar>Limpar mesa</button>
        </div>
        <p class="mesa-nota">Esta lista fica só no seu celular. O pedido é feito com o garçom.</p>
      </div>`;
  };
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
      if (!confirm("Limpar todos os itens da sua mesa?")) return;
      estado.mesa.itens = [];
      estado.mesa.pessoas = 1;
    } else if (b.hasAttribute("data-garcom")) {
      return mostrarAoGarcom();
    } else return;
    salvarMesa();
    desenhar();
  };
  d.onchange = (e) => {
    if (e.target.matches("[data-taxa]")) { estado.mesa.taxa = e.target.checked; salvarMesa(); desenhar(); }
  };
  desenhar();
  abrirFolha(d);
}

function mostrarAoGarcom() {
  const d = $("#tela-garcom");
  const { total } = contasMesa();
  d.innerHTML = `
    <h2>Pedido</h2>
    <p>Mostre esta tela ao garçom.</p>
    <ul>${estado.mesa.itens.map((l) => `<li><b>${l.qtd}×</b><span>${esc(l.nome)}<small>${esc(l.rotulo)}</small></span></li>`).join("")}</ul>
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
    return adicionarNaMesa(item, precosValidos(item)[0]);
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
  estado.mesa.itens = estado.mesa.itens.filter((l) => estado.itensPorId[l.id]);
  salvarMesa();
}

iniciar();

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
