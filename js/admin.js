import { fonte, usandoBanco } from "./dados.js";
import { iniciarEquipe } from "./equipe.js";
import { icone, nomeIcone, ICONES_CATEGORIA } from "./icones.js";
import { esc, normalizar, prepararFoto, SELOS, slug } from "./util.js";

const $ = (s, el = document) => el.querySelector(s);

const estado = { dados: null, filtroTexto: "", filtroCategoria: "", soPendentes: false };

/* ================= Gravação ================= */

let tempoAviso;
function aviso(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visivel");
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => t.classList.remove("visivel"), 2200);
}

// O cardápio inteiro é gravado de uma vez (1 documento no Firestore).
async function gravar(msg = "Salvo ✓") {
  try {
    await fonte.gravarTudo(estado.dados);
    aviso(msg);
    atualizarFaixaBanco();
    return true;
  } catch (erro) {
    alert(erro.message || "Não foi possível salvar.");
    return false;
  }
}

const salvarItem = (item, msg) => gravar(msg);
const salvarCategoria = (cat, msg) => gravar(msg);

/* ================= Lista de itens ================= */

function categoria(id) {
  return estado.dados.categorias.find((c) => c.id === id);
}

function fotoMini(item) {
  const reserva = categoria(item.categoria)?.icone || "prato";
  return `<img src="${esc(item.foto)}" alt="" loading="lazy" data-icone="${esc(reserva)}">`;
}

// Foto que não carrega vira o ícone da categoria
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.dataset.icone) img.outerHTML = icone(nomeIcone(img.dataset.icone));
}, true);

function renderizarItens() {
  const { itens, categorias } = estado.dados;
  const termo = normalizar(estado.filtroTexto);
  const filtrados = itens.filter((i) =>
    (!estado.filtroCategoria || i.categoria === estado.filtroCategoria) &&
    (!termo || normalizar(i.nome).includes(termo)) &&
    (!estado.soPendentes || i.conferir));

  const pendentes = itens.filter((i) => i.conferir).length;
  const botaoPend = $("#pendencias");
  botaoPend.hidden = pendentes === 0 && !estado.soPendentes;
  botaoPend.innerHTML = estado.soPendentes
    ? "Mostrando só os itens a conferir. <u>Ver todos</u>"
    : `${icone("alerta")} <b>${pendentes} ${pendentes === 1 ? "item precisa" : "itens precisam"} ser conferidos</b> (preço ou nome pouco legível no cardápio impresso). <u>Ver</u>`;

  const html = categorias
    .map((c) => {
      const doGrupo = filtrados.filter((i) => i.categoria === c.id);
      if (!doGrupo.length) return "";
      return `<h2 class="grupo">${icone(nomeIcone(c.icone))} ${esc(c.nome)} <small>${doGrupo.length} ${doGrupo.length === 1 ? "item" : "itens"}${c.ativo ? "" : " · categoria desligada"}</small></h2>
        ${doGrupo.map(linhaItem).join("")}`;
    })
    .join("");
  $("#lista-itens").innerHTML = html || `<p class="dica">Nenhum item encontrado.</p>`;
}

function linhaItem(item) {
  return `
    <article class="item-admin ${item.disponivel ? "" : "item-admin--off"}" data-id="${esc(item.id)}">
      <div class="item-admin__foto">${fotoMini(item)}</div>
      <div>
        <p class="item-admin__nome">${esc(item.nome)} ${item.conferir ? `<span class="alerta" title="${esc(item.conferir)}">${icone("alerta")} conferir</span>` : ""}</p>
        <div class="item-admin__precos">
          ${item.precos.length ? item.precos.map((p, i) => `
            <label class="preco-rapido"><span>${esc(p.rotulo || "Preço")}</span>
              <input type="number" inputmode="decimal" min="0" step="0.5" value="${p.valor ?? ""}" data-preco="${i}" aria-label="Preço ${esc(p.rotulo)} de ${esc(item.nome)}">
            </label>`).join("") : `<span class="dica">Sem preço</span>`}
        </div>
      </div>
      <div class="item-admin__acoes">
        <label class="interruptor"><input type="checkbox" data-disponivel ${item.disponivel ? "checked" : ""}><span class="interruptor__trilho"></span>${item.disponivel ? "Disponível" : "Esgotado"}</label>
        <button class="editar" data-editar>Editar</button>
      </div>
    </article>`;
}

$("#lista-itens").addEventListener("change", async (e) => {
  const linha = e.target.closest("[data-id]");
  if (!linha) return;
  const item = estado.dados.itens.find((i) => i.id === linha.dataset.id);
  if (e.target.matches("[data-preco]")) {
    const v = e.target.value === "" ? null : Number(e.target.value.replace(",", "."));
    item.precos[e.target.dataset.preco].valor = v;
    await salvarItem(item, `Preço de ${item.nome} atualizado ✓`);
  }
  if (e.target.matches("[data-disponivel]")) {
    item.disponivel = e.target.checked;
    await salvarItem(item, item.disponivel ? `${item.nome} disponível ✓` : `${item.nome} marcado como esgotado`);
    renderizarItens();
  }
});

$("#lista-itens").addEventListener("click", (e) => {
  if (!e.target.closest("[data-editar]")) return;
  abrirEditor(e.target.closest("[data-id]").dataset.id);
});

$("#filtro-texto").addEventListener("input", (e) => { estado.filtroTexto = e.target.value; renderizarItens(); });
$("#filtro-categoria").addEventListener("change", (e) => { estado.filtroCategoria = e.target.value; renderizarItens(); });
$("#pendencias").addEventListener("click", () => { estado.soPendentes = !estado.soPendentes; renderizarItens(); });
$("#novo-item").addEventListener("click", () => abrirEditor(null));

function preencherFiltroCategorias() {
  $("#filtro-categoria").innerHTML = `<option value="">Todas as categorias</option>` +
    estado.dados.categorias.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("");
  $("#filtro-categoria").value = estado.filtroCategoria;
}

/* ================= Editor de item ================= */

function abrirEditor(id) {
  const original = id ? estado.dados.itens.find((i) => i.id === id) : null;
  const item = original
    ? structuredClone(original)
    : { id: "", categoria: estado.filtroCategoria || estado.dados.categorias[0]?.id, nome: "", descricao: "", foto: "", precos: [{ rotulo: "", valor: null }], selos: [], destaque: false, disponivel: true, conferir: null };
  let novaFoto = null;
  const d = $("#editor");

  const variacoes = () => item.precos.map((p, i) => `
    <div class="variacao">
      <input placeholder="Tamanho (ex.: 500g, Meia)" value="${esc(p.rotulo)}" data-rotulo="${i}" aria-label="Tamanho">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="R$" value="${p.valor ?? ""}" data-valor="${i}" aria-label="Preço">
      <button type="button" data-remover="${i}" aria-label="Remover tamanho">✕</button>
    </div>`).join("");

  d.innerHTML = `
    <form method="dialog" novalidate>
      <h2>${original ? "Editar item" : "Novo item"}</h2>
      <div class="editor__foto">
        <div class="previa" id="previa">${item.foto ? `<img src="${esc(item.foto)}" alt="">` : icone("camera")}</div>
        <div>
          <span class="botao botao--escuro botao-arquivo">Trocar foto
            <input type="file" accept="image/*" id="arquivo-foto" aria-label="Escolher foto">
          </span>
          <p>Tire a foto com o celular, com luz natural. Ela é recortada e reduzida automaticamente.</p>
        </div>
      </div>
      <label class="campo">Nome<input name="nome" required value="${esc(item.nome)}"></label>
      <label class="campo">Categoria
        <select name="categoria">${estado.dados.categorias.map((c) => `<option value="${esc(c.id)}" ${c.id === item.categoria ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select>
      </label>
      <label class="campo">Descrição<textarea name="descricao" placeholder="O que vem no prato, acompanhamentos…">${esc(item.descricao)}</textarea></label>
      <div class="campo">
        <strong style="font-size:14px">Preços</strong>
        <div class="variacoes" id="variacoes">${variacoes()}</div>
        <button type="button" class="secundario" id="add-variacao">+ Adicionar tamanho</button>
      </div>
      <div>
        <strong style="font-size:14px">Selos</strong>
        <div class="opcoes-selos">${Object.entries(SELOS).map(([k, s]) => `<label><input type="checkbox" name="selo" value="${k}" ${item.selos.includes(k) ? "checked" : ""}> ${icone(s.icone)} ${s.texto}</label>`).join("")}</div>
      </div>
      <div class="linha-interruptores">
        <label class="interruptor"><input type="checkbox" name="disponivel" ${item.disponivel ? "checked" : ""}><span class="interruptor__trilho"></span>Disponível hoje</label>
        <label class="interruptor"><input type="checkbox" name="destaque" ${item.destaque ? "checked" : ""}><span class="interruptor__trilho"></span>Destacar no topo</label>
      </div>
      ${item.conferir ? `<div class="conferir">${icone("alerta")} <b>A conferir:</b> ${esc(item.conferir)}<br><label><input type="checkbox" name="conferido"> Já conferi, está certo</label></div>` : ""}
      <div class="editor__rodape">
        ${original ? `<button type="button" class="botao botao--perigo" id="excluir">Excluir</button>` : "<span></span>"}
        <div>
          <button type="button" class="botao botao--claro" id="cancelar">Cancelar</button>
          <button type="submit" class="botao">Salvar</button>
        </div>
      </div>
    </form>`;

  const lerVariacoes = () => {
    d.querySelectorAll("[data-rotulo]").forEach((el) => (item.precos[el.dataset.rotulo].rotulo = el.value.trim()));
    d.querySelectorAll("[data-valor]").forEach((el) => {
      item.precos[el.dataset.valor].valor = el.value === "" ? null : Number(el.value.replace(",", "."));
    });
  };

  d.querySelector("#add-variacao").onclick = () => {
    lerVariacoes();
    item.precos.push({ rotulo: "", valor: null });
    d.querySelector("#variacoes").innerHTML = variacoes();
  };
  d.querySelector("#variacoes").onclick = (e) => {
    const b = e.target.closest("[data-remover]");
    if (!b) return;
    lerVariacoes();
    item.precos.splice(Number(b.dataset.remover), 1);
    d.querySelector("#variacoes").innerHTML = variacoes();
  };
  d.querySelector("#arquivo-foto").onchange = async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    try {
      novaFoto = await prepararFoto(arquivo);
      d.querySelector("#previa").innerHTML = `<img src="${URL.createObjectURL(novaFoto)}" alt="">`;
    } catch {
      alert("Não foi possível ler esta imagem. Tente outra foto.");
    }
  };
  d.querySelector("#cancelar").onclick = () => d.close();
  d.querySelector("#excluir")?.addEventListener("click", async () => {
    if (!confirm(`Excluir "${original.nome}" do cardápio?`)) return;
    estado.dados.itens = estado.dados.itens.filter((i) => i.id !== original.id);
    await gravar("Item excluído");
    d.close();
    renderizarItens();
  });

  d.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    lerVariacoes();
    item.nome = f.nome.value.trim();
    if (!item.nome) { f.nome.focus(); return; }
    item.categoria = f.categoria.value;
    item.descricao = f.descricao.value.trim();
    item.precos = item.precos.filter((p) => p.rotulo || p.valor !== null);
    item.selos = [...f.querySelectorAll('[name="selo"]:checked')].map((el) => el.value);
    item.disponivel = f.disponivel.checked;
    item.destaque = f.destaque.checked;
    if (f.conferido?.checked) item.conferir = null;

    if (!item.id) {
      let base = slug(item.nome), id = base, n = 2;
      while (estado.dados.itens.some((i) => i.id === id)) id = `${base}-${n++}`;
      item.id = id;
      item.ordem = Math.max(0, ...estado.dados.itens.map((i) => i.ordem)) + 1;
    }

    const botao = f.querySelector('[type="submit"]');
    botao.disabled = true;
    botao.textContent = "Salvando…";
    try {
      if (novaFoto) {
        item.foto = await fonte.enviarFoto(novaFoto, item.id);
      }
    } catch (erro) {
      alert(erro.message);
      botao.disabled = false;
      botao.textContent = "Salvar";
      return;
    }

    const i = estado.dados.itens.findIndex((x) => x.id === item.id);
    const anterior = i >= 0 ? estado.dados.itens[i] : null;
    if (i >= 0) estado.dados.itens[i] = item;
    else estado.dados.itens.push(item);

    if (await salvarItem(item, `${item.nome} salvo ✓`)) {
      d.close();
      renderizarItens();
    } else {
      // desfaz a alteração local se o servidor recusou
      if (anterior) estado.dados.itens[i] = anterior;
      else estado.dados.itens.pop();
      botao.disabled = false;
      botao.textContent = "Salvar";
    }
  };

  d.showModal();
}

/* ================= Categorias ================= */

function renderizarCategorias() {
  const { categorias, itens } = estado.dados;
  $("#lista-categorias").innerHTML = categorias.map((c, i) => `
    <article class="cat-admin" data-cat="${esc(c.id)}">
      <div class="cat-admin__ordem">
        <button data-mover="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir ${esc(c.nome)}">▲</button>
        <button data-mover="1" ${i === categorias.length - 1 ? "disabled" : ""} aria-label="Descer ${esc(c.nome)}">▼</button>
      </div>
      <div class="cat-admin__campos">
        <span class="cat-admin__icone">${icone(nomeIcone(c.icone))}</span>
        <select data-campo="icone" aria-label="Ícone da categoria">${ICONES_CATEGORIA.map(([v, t]) => `<option value="${v}" ${nomeIcone(c.icone) === v ? "selected" : ""}>${t}</option>`).join("")}</select>
        <input data-campo="nome" value="${esc(c.nome)}" aria-label="Nome da categoria">
        <input class="largo" data-campo="descricao" value="${esc(c.descricao)}" placeholder="Descrição curta" aria-label="Descrição">
        <select class="largo" data-campo="layout" aria-label="Estilo">
          <option value="grande" ${c.layout !== "compacto" ? "selected" : ""}>Cards grandes com foto</option>
          <option value="compacto" ${c.layout === "compacto" ? "selected" : ""}>Lista compacta</option>
        </select>
      </div>
      <div class="cat-admin__fim">
        <label class="interruptor"><input type="checkbox" data-campo="ativo" ${c.ativo ? "checked" : ""}><span class="interruptor__trilho"></span>${c.ativo ? "Visível" : "Oculta"}</label>
        <span class="dica">${itens.filter((x) => x.categoria === c.id).length} itens</span>
      </div>
    </article>`).join("");
}

$("#lista-categorias").addEventListener("change", async (e) => {
  const campo = e.target.dataset.campo;
  if (!campo) return;
  const cat = categoria(e.target.closest("[data-cat]").dataset.cat);
  cat[campo] = campo === "ativo" ? e.target.checked : e.target.value.trim();
  await salvarCategoria(cat, `Categoria ${cat.nome} salva ✓`);
  if (campo === "ativo" || campo === "icone") renderizarCategorias();
  if (campo === "icone") renderizarItens();
  preencherFiltroCategorias();
});

$("#lista-categorias").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-mover]");
  if (!b) return;
  const lista = estado.dados.categorias;
  const i = lista.findIndex((c) => c.id === b.closest("[data-cat]").dataset.cat);
  const j = i + Number(b.dataset.mover);
  [lista[i], lista[j]] = [lista[j], lista[i]];
  lista.forEach((c, n) => (c.ordem = n));
  await gravar("Ordem atualizada ✓");
  renderizarCategorias();
  renderizarItens();
});

$("#nova-categoria").addEventListener("click", async () => {
  const nome = prompt("Nome da nova categoria:");
  if (!nome?.trim()) return;
  let id = slug(nome), n = 2;
  while (categoria(id)) id = `${slug(nome)}-${n++}`;
  const cat = { id, nome: nome.trim(), descricao: "", icone: "prato", ordem: estado.dados.categorias.length, dia_semana: null, layout: "grande", ativo: true };
  estado.dados.categorias.push(cat);
  await salvarCategoria(cat, "Categoria criada ✓");
  renderizarCategorias();
  preencherFiltroCategorias();
});

/* ================= Informações ================= */

function preencherInfo() {
  const f = $("#form-info");
  for (const el of f.elements) if (el.name) el.value = estado.dados.restaurante[el.name] ?? "";
}

$("#form-info").addEventListener("submit", async (e) => {
  e.preventDefault();
  const r = estado.dados.restaurante;
  const novos = {};
  for (const el of e.target.elements) if (el.name) novos[el.name] = el.value.trim();
  Object.assign(r, novos);
  await gravar("Informações salvas ✓");
  $("#topo-nome").textContent = r.nome;
});

/* ================= Guias ================= */

document.querySelectorAll(".guia").forEach((g) =>
  g.addEventListener("click", () => {
    document.querySelectorAll(".guia").forEach((x) => {
      x.classList.toggle("ativa", x === g);
      x.setAttribute("aria-selected", x === g);
    });
    document.querySelectorAll(".guia-conteudo").forEach((s) => (s.hidden = s.id !== `guia-${g.dataset.guia}`));
  }));

/* ================= Modo demonstração ================= */

$("#baixar-json").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(estado.dados, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "menu.json" });
  a.click();
});
$("#restaurar").addEventListener("click", async () => {
  if (!confirm("Descartar todas as alterações feitas neste navegador e voltar ao cardápio original?")) return;
  await fonte.restaurarOriginal();
  location.reload();
});

/* ================= Início ================= */

async function abrirPainel() {
  try {
    estado.dados = await fonte.carregar({ admin: true });
  } catch (erro) {
    alert(`Não foi possível carregar o cardápio: ${erro.message}`);
    return;
  }
  $("#tela-entrar").hidden = true;
  $("#painel").hidden = false;
  $("#faixa-demo").hidden = usandoBanco;
  $("#sair").hidden = !usandoBanco;
  atualizarFaixaBanco();
  $("#topo-nome").textContent = estado.dados.restaurante.nome || "";
  preencherFiltroCategorias();
  renderizarItens();
  renderizarCategorias();
  preencherInfo();
}

$("#form-entrar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  $("#erro-entrar").textContent = "";
  try {
    await fonte.entrar(f.email.value.trim(), f.senha.value);
    iniciar();
  } catch (erro) {
    $("#erro-entrar").textContent = erro.message;
  }
});

$("#sair").addEventListener("click", async () => {
  await fonte.sair();
  location.reload();
});

/* ================= Banco de dados (Firebase) ================= */

// Enquanto o cardápio não estiver no Firestore, o painel mostra o data/menu.json e
// oferece enviá-lo. Qualquer alteração salva também envia o cardápio inteiro.
function atualizarFaixaBanco() {
  $("#faixa-banco").hidden = !(usandoBanco && fonte.bancoVazio());
}
$("#enviar-banco").addEventListener("click", async (e) => {
  e.target.disabled = true;
  e.target.textContent = "Enviando…";
  const ok = await gravar("Cardápio enviado ao banco ✓");
  e.target.disabled = false;
  e.target.textContent = "Enviar cardápio para o banco";
  if (ok) atualizarFaixaBanco();
});

async function iniciar() {
  if (!usandoBanco) return abrirPainel();
  const usuario = await fonte.usuario().catch(() => null);
  if (!usuario) {
    $("#tela-entrar").hidden = false;
    return;
  }
  $("#quem").textContent = `Conectado como ${usuario.email} · código do usuário (UID): ${usuario.uid}`;
  iniciarEquipe(aviso);
  abrirPainel();
}

iniciar();
