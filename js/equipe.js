// Aba "Garçons" do painel do dono: cadastrar, desligar e religar garçons.
// Cada garçom fica em equipe/{uid} = { nome, email, ativo, criado } no Firestore.
// As regras (firebase/firestore.rules) só deixam ver os pedidos quem está ativo nessa lista.
import { criarConta, firebase } from "./firebase.js";
import { esc } from "./util.js";

const $ = (s) => document.querySelector(s);
let garcons = [];

async function listar() {
  const { fs, db } = await firebase();
  const snap = await fs.getDocs(fs.collection(db, "equipe"));
  garcons = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
    .sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome, "pt-BR"));
}

function desenhar() {
  const ativos = garcons.filter((g) => g.ativo).length;
  $("#resumo-garcons").textContent = garcons.length
    ? `${ativos} ${ativos === 1 ? "garçom ativo" : "garçons ativos"}${garcons.length > ativos ? ` · ${garcons.length - ativos} desligado(s)` : ""}`
    : "Nenhum garçom cadastrado ainda.";
  $("#lista-garcons").innerHTML = garcons.map((g) => `
    <article class="garcom-admin ${g.ativo ? "" : "garcom-admin--desligado"}">
      <div class="garcom-admin__info">
        <strong>${esc(g.nome)}</strong>
        <span>${esc(g.email)}</span>
      </div>
      <label class="interruptor">
        <input type="checkbox" data-ativo="${esc(g.uid)}" ${g.ativo ? "checked" : ""}>
        <span class="interruptor__trilho"></span>${g.ativo ? "Ativo" : "Desligado"}
      </label>
    </article>`).join("");
}

async function atualizarTela(aviso) {
  try {
    await listar();
    desenhar();
  } catch (erro) {
    console.error(erro);
    $("#resumo-garcons").textContent = "Não foi possível carregar a lista de garçons.";
    aviso?.("Sem permissão ou sem internet para ver os garçons");
  }
}

export function iniciarEquipe(aviso) {
  $("#guia-botao-garcons").hidden = false;
  let carregou = false;
  // Só busca a lista quando o dono abre a aba (economiza leituras)
  $("#guia-botao-garcons").addEventListener("click", () => {
    if (!carregou) { carregou = true; atualizarTela(aviso); }
  });

  $("#form-garcom").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const nome = f.nome.value.trim().slice(0, 30);
    const email = f.email.value.trim().toLowerCase();
    const senha = f.senha.value;
    $("#erro-garcom").textContent = "";
    if (garcons.some((g) => g.email === email)) {
      $("#erro-garcom").textContent = "Este e-mail já está na lista. Para liberar de novo, ligue o garçom abaixo.";
      return;
    }
    const botao = f.querySelector('[type="submit"]');
    botao.disabled = true;
    botao.textContent = "Cadastrando…";
    try {
      const uid = await criarConta(email, senha);
      const { fs, db } = await firebase();
      await fs.setDoc(fs.doc(db, "equipe", uid), { nome, email, ativo: true, criado: fs.serverTimestamp() });
      f.reset();
      aviso(`${nome} cadastrado ✓ Já pode entrar no painel de pedidos`);
      await atualizarTela(aviso);
    } catch (erro) {
      $("#erro-garcom").textContent = erro.message || "Não foi possível cadastrar.";
    } finally {
      botao.disabled = false;
      botao.textContent = "Cadastrar garçom";
    }
  });

  $("#lista-garcons").addEventListener("change", async (e) => {
    const caixa = e.target.closest("[data-ativo]");
    if (!caixa) return;
    const g = garcons.find((x) => x.uid === caixa.dataset.ativo);
    if (!g) return;
    const ativo = caixa.checked;
    if (!ativo && !confirm(`Desligar ${g.nome}? Ele não vai mais conseguir ver nem pegar pedidos.`)) {
      caixa.checked = true;
      return;
    }
    try {
      const { fs, db } = await firebase();
      await fs.updateDoc(fs.doc(db, "equipe", g.uid), { ativo });
      g.ativo = ativo;
      aviso(ativo ? `${g.nome} liberado ✓` : `${g.nome} desligado`);
      desenhar();
    } catch (erro) {
      console.error(erro);
      caixa.checked = !ativo;
      aviso("Não foi possível alterar. Tente de novo.");
    }
  });
}
