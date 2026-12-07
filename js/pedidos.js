// Pedidos da mesa para o painel do garçom.
//
// Três modos:
// - "firebase": com FIREBASE_CONFIG e PEDIDOS_NO_FIREBASE em js/config.js. O pedido vai para o
//   Firestore e aparece na hora no painel dos garçons (garcom.html).
// - "demo": para testar sem banco de dados (localhost ou ?demo=1 na URL). Os pedidos
//   ficam no navegador e passam entre abas do mesmo aparelho.
// - "whatsapp": site publicado sem banco de dados. O pedido é enviado pelo WhatsApp
//   do restaurante.
import { erroLogin, firebase, noEmulador, temFirebase } from "./firebase.js";
import { PEDIDOS_NO_FIREBASE } from "./config.js";

const JANELA_HORAS = 12; // o painel mostra os pedidos das últimas 12 horas

const params = new URLSearchParams(location.search);
if (params.has("demo")) localStorage.setItem("cardapio:demo-pedidos", "1");
const ehDemo = ["localhost", "127.0.0.1"].includes(location.hostname) || localStorage.getItem("cardapio:demo-pedidos") === "1";

export const modo = temFirebase && (PEDIDOS_NO_FIREBASE || noEmulador) ? "firebase" : ehDemo ? "demo" : "whatsapp";

export const STATUS = {
  novo: "Enviado · aguardando o garçom",
  recebido: "Garçom a caminho",
  entregue: "Entregue",
  cancelado: "Cancelado",
  pago: "Pago",
  whatsapp: "Enviado pelo WhatsApp",
};

/* ================= Firebase ================= */

function doDoc(snap) {
  const d = snap.data();
  return { id: snap.id, ...d, criado: d.criado?.toMillis?.() ?? Date.now() };
}

const viaFirebase = {
  async enviar(pedido) {
    const { fs, db } = await firebase();
    const ref = await fs.addDoc(fs.collection(db, "pedidos"), { ...pedido, status: "novo", garcom: "", criado: fs.serverTimestamp() });
    return ref.id;
  },
  async acompanhar(id, cb) {
    const { fs, db } = await firebase();
    return fs.onSnapshot(fs.doc(db, "pedidos", id), (s) => cb(s.exists() ? doDoc(s) : null), () => {});
  },
  async ouvir(cb, erro) {
    const { fs, db } = await firebase();
    const desde = fs.Timestamp.fromMillis(Date.now() - JANELA_HORAS * 3600e3);
    const q = fs.query(fs.collection(db, "pedidos"), fs.where("criado", ">=", desde), fs.orderBy("criado", "desc"));
    return fs.onSnapshot(q, (s) => cb(s.docs.map(doDoc)), erro);
  },
  async atualizar(id, campos) {
    const { fs, db } = await firebase();
    await fs.updateDoc(fs.doc(db, "pedidos", id), campos);
  },
  async entrar(email, senha) {
    const { auth, a } = await firebase();
    try {
      await auth.signInWithEmailAndPassword(a, email, senha);
    } catch (e) {
      throw new Error(erroLogin(e));
    }
  },
  async sair() {
    const { auth, a } = await firebase();
    await auth.signOut(a);
  },
  async aoMudarUsuario(cb) {
    const { auth, a } = await firebase();
    return auth.onAuthStateChanged(a, (u) => cb(u ? { email: u.email, uid: u.uid } : null));
  },
  /** Cadastro do garçom feito pelo dono (equipe/{uid}): { nome, ativo }. null = login de equipe. */
  async perfil(uid) {
    const { fs, db } = await firebase();
    const s = await fs.getDoc(fs.doc(db, "equipe", uid));
    return s.exists() ? s.data() : null;
  },
};

/* ================= Demonstração (mesmo aparelho) ================= */

const CHAVE = "cardapio:pedidos-demo";
const canal = "BroadcastChannel" in window ? new BroadcastChannel("cardapio-pedidos") : null;
const ouvintes = new Set();

function lerDemo() {
  try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; }
}
function gravarDemo(lista) {
  const limite = Date.now() - JANELA_HORAS * 3600e3;
  localStorage.setItem(CHAVE, JSON.stringify(lista.filter((p) => p.criado >= limite)));
  avisarDemo();
  canal?.postMessage("mudou");
}
function avisarDemo() { ouvintes.forEach((f) => f()); }
canal?.addEventListener("message", avisarDemo);
window.addEventListener("storage", (e) => { if (e.key === CHAVE) avisarDemo(); });

function assinarDemo(f) {
  ouvintes.add(f);
  f();
  return () => ouvintes.delete(f);
}

const viaDemo = {
  async enviar(pedido) {
    const id = `demo-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    gravarDemo([{ ...pedido, id, status: "novo", garcom: "", criado: Date.now() }, ...lerDemo()]);
    return id;
  },
  async acompanhar(id, cb) {
    return assinarDemo(() => cb(lerDemo().find((p) => p.id === id) || null));
  },
  async ouvir(cb) {
    return assinarDemo(() => cb(lerDemo().sort((a, b) => b.criado - a.criado)));
  },
  async atualizar(id, campos) {
    gravarDemo(lerDemo().map((p) => (p.id === id ? { ...p, ...campos } : p)));
  },
  async entrar() {},
  async sair() {},
  async aoMudarUsuario(cb) { cb({ email: "demonstracao" }); return () => {}; },
  async perfil() { return null; },
};

export const pedidos = modo === "firebase" ? viaFirebase : viaDemo;

/* ================= WhatsApp ================= */

export function linkWhatsApp(numero, { tipo, mesa, itens, obs, total }, dinheiro) {
  const n = String(numero || "").replace(/\D/g, "");
  if (!n) return "";
  const linhas = [
    `*${tipo === "conta" ? "Conta" : "Pedido"} · Mesa ${mesa}*`,
    ...itens.map((l) => `${l.qtd}× ${l.nome}${l.rotulo ? ` (${l.rotulo})` : ""}`),
    obs ? `Obs.: ${obs}` : "",
    `${tipo === "conta" ? "Total" : "Total estimado"}: ${dinheiro(total)}`,
  ].filter(Boolean);
  return `https://wa.me/${n.startsWith("55") ? n : "55" + n}?text=${encodeURIComponent(linhas.join("\n"))}`;
}
