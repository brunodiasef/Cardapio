// Camada de dados: o resto do app não sabe se os dados vêm do Supabase ou do
// arquivo local. As duas fontes têm a mesma interface.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const usandoSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const CHAVE_DEMO = "cardapio:demo";
const CHAVE_SESSAO = "cardapio:sessao";

/** Deixa os dados num formato único, com valores padrão preenchidos. */
export function normalizar(dados) {
  const categorias = (dados.categorias || []).map((c, i) => ({
    descricao: "", icone: "", layout: "grande", ativo: true, dia_semana: null,
    ...c, ordem: c.ordem ?? i,
  }));
  const itens = (dados.itens || []).map((it, i) => ({
    descricao: "", precos: [], selos: [], destaque: false, disponivel: true, conferir: null,
    ...it,
    foto: it.foto || `img/itens/${it.id}.webp`,
    ordem: it.ordem ?? i,
    selos: it.selos || [],
    precos: (it.precos || []).map((p) => ({ rotulo: p.rotulo || "", valor: p.valor === "" ? null : p.valor })),
  }));
  categorias.sort((a, b) => a.ordem - b.ordem);
  itens.sort((a, b) => a.ordem - b.ordem);
  return { restaurante: dados.restaurante || {}, categorias, itens };
}

/* ------------------------------------------------------------------ */
/* Fonte local (modo demonstração)                                     */
/* ------------------------------------------------------------------ */

// Impressão digital do menu.json publicado: quando ele muda, as edições de teste
// feitas no painel (que ficam só no navegador) são descartadas, para nunca esconder
// uma versão nova do cardápio.
let versaoArquivo = "";
function impressao(texto) {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) | 0;
  return `${texto.length}:${h}`;
}

async function lerArquivo() {
  const r = await fetch("data/menu.json", { cache: "no-cache" });
  if (!r.ok) throw new Error("Não foi possível carregar o cardápio.");
  const texto = await r.text();
  versaoArquivo = impressao(texto);
  return JSON.parse(texto);
}

const fonteLocal = {
  tipo: "local",
  async carregar() {
    const arquivo = await lerArquivo();
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_DEMO));
      if (salvo?.versao === versaoArquivo && salvo.dados) return normalizar(salvo.dados);
    } catch {}
    localStorage.removeItem(CHAVE_DEMO);
    return normalizar(arquivo);
  },
  async gravarTudo(dados) {
    try {
      localStorage.setItem(CHAVE_DEMO, JSON.stringify({ versao: versaoArquivo, dados }));
    } catch {
      throw new Error("Sem espaço no navegador para salvar. Use fotos menores ou conecte o banco de dados.");
    }
  },
  async restaurarOriginal() {
    localStorage.removeItem(CHAVE_DEMO);
  },
};

/* ------------------------------------------------------------------ */
/* Supabase (REST direto, sem bibliotecas externas)                   */
/* ------------------------------------------------------------------ */

function sessao() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch { return null; }
}

function guardarSessao(s) {
  if (!s) return localStorage.removeItem(CHAVE_SESSAO);
  localStorage.setItem(CHAVE_SESSAO, JSON.stringify({
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expira: Date.now() + (s.expires_in || 3600) * 1000,
    email: s.user?.email,
  }));
}

async function token() {
  const s = sessao();
  if (!s) return null;
  if (Date.now() < s.expira - 60_000) return s.access_token;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: s.refresh_token }),
  });
  if (!r.ok) { guardarSessao(null); return null; }
  const nova = await r.json();
  guardarSessao(nova);
  return nova.access_token;
}

async function rest(caminho, { method = "GET", body, prefer, auth = false } = {}) {
  const headers = { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" };
  const t = auth ? await token() : null;
  headers.Authorization = `Bearer ${t || SUPABASE_ANON_KEY}`;
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    const erro = await r.json().catch(() => ({}));
    throw new Error(erro.message || `Erro ${r.status} ao falar com o banco de dados.`);
  }
  return r.status === 204 ? null : r.json();
}

const CAMPOS_ITEM = "id,categoria,nome,descricao,foto,precos,selos,destaque,disponivel,ordem";

const fonteSupabase = {
  tipo: "supabase",
  async carregar({ admin = false } = {}) {
    const camposItem = admin ? `${CAMPOS_ITEM},conferir` : CAMPOS_ITEM;
    const [restaurante, categorias, itens] = await Promise.all([
      rest("restaurante?id=eq.1&select=*", { auth: admin }),
      rest("categorias?select=*&order=ordem", { auth: admin }),
      rest(`itens?select=${camposItem}&order=ordem`, { auth: admin }),
    ]);
    return normalizar({ restaurante: restaurante[0] || {}, categorias, itens });
  },
  async salvarItem(item) {
    const { id, categoria, nome, descricao, foto, precos, selos, destaque, disponivel, ordem, conferir } = item;
    await rest("itens", {
      method: "POST", auth: true, prefer: "resolution=merge-duplicates",
      body: { id, categoria, nome, descricao, foto, precos, selos, destaque, disponivel, ordem, conferir },
    });
  },
  async excluirItem(id) {
    await rest(`itens?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", auth: true });
  },
  async salvarCategoria(c) {
    const { id, nome, descricao, icone, ordem, dia_semana, layout, ativo } = c;
    await rest("categorias", {
      method: "POST", auth: true, prefer: "resolution=merge-duplicates",
      body: { id, nome, descricao, icone, ordem, dia_semana, layout, ativo },
    });
  },
  async salvarRestaurante(r) {
    await rest("restaurante?id=eq.1", { method: "PATCH", auth: true, body: r });
  },
  async enviarFoto(blob, nome) {
    const t = await token();
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const caminho = `itens/${nome}-${Date.now()}.${ext}`;
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${caminho}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${t}`, "Content-Type": blob.type, "x-upsert": "true" },
      body: blob,
    });
    if (!r.ok) throw new Error("Não foi possível enviar a foto.");
    return `${SUPABASE_URL}/storage/v1/object/public/fotos/${caminho}`;
  },
  async entrar(email, senha) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(dados.error_description || dados.msg || "E-mail ou senha incorretos.");
    guardarSessao(dados);
  },
  sair() { guardarSessao(null); },
  logado() { return Boolean(sessao()); },
  emailLogado() { return sessao()?.email || ""; },
};

export const fonte = usandoSupabase ? fonteSupabase : fonteLocal;
