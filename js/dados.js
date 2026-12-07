// Camada de dados: o resto do app não sabe se os dados vêm do Firebase ou do
// arquivo local. As duas fontes têm a mesma interface.
//
// No Firestore, para gastar poucas leituras (o plano grátis dá 50 mil por dia):
// - cardapio/atual: o cardápio INTEIRO num documento só, no campo "json".
//   Cada visita ao cardápio gasta 1 leitura.
// - fotos/lote-1, fotos/lote-2...: as fotos trocadas pelo painel, ~80 KB cada, em
//   pacotes de até ~900 KB (o limite de um documento é 1 MB). O celular guarda os
//   pacotes e só baixa de novo quando mudam.
// - As fotos que já vêm com o site (img/itens/*.webp) continuam como arquivos: não
//   gastam leitura nenhuma.
import { FIREBASE_CONFIG } from "./config.js";
import { firebase, temFirebase, usuarioAtual, erroLogin, noEmulador } from "./firebase.js";
import { blobParaDataURL } from "./util.js";

export const usandoBanco = temFirebase;

const CHAVE_DEMO = "cardapio:demo";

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
/* Arquivo publicado (data/menu.json)                                 */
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

/* ------------------------------------------------------------------ */
/* Fonte local (modo demonstração)                                     */
/* ------------------------------------------------------------------ */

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
  async enviarFoto(blob) {
    return blobParaDataURL(blob);
  },
  async restaurarOriginal() {
    localStorage.removeItem(CHAVE_DEMO);
  },
};

/* ------------------------------------------------------------------ */
/* Firebase                                                            */
/* ------------------------------------------------------------------ */

const REST = `${noEmulador ? "http://127.0.0.1:8081" : "https://firestore.googleapis.com"}/v1/projects/${FIREBASE_CONFIG?.projectId}/databases/(default)/documents`;
const CHAVE_COPIA = "cardapio:copia-banco"; // última versão lida, para abrir sem sinal
const CACHE_FOTOS = "cardapio-fotos";       // pacotes de fotos guardados no celular
const LIMITE_LOTE = 900_000;                // caracteres por pacote de fotos
const PREFIXO_LOTE = "lote:";               // item.foto = "lote:lote-1" → foto no pacote lote-1

/** Lê o campo "json" de um documento pela API REST (sem o SDK). null = não existe. */
async function lerJsonRest(caminho) {
  const r = await fetch(`${REST}/${caminho}?key=${FIREBASE_CONFIG.apiKey}`, { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Erro ${r.status} ao ler o cardápio.`);
  const doc = await r.json();
  return doc.fields?.json?.stringValue ?? null;
}

/** Pacotes de fotos para o cardápio público, guardados no celular por versão. */
async function lerLotesPublico(lotes, usados) {
  const cache = "caches" in window ? await caches.open(CACHE_FOTOS).catch(() => null) : null;
  const resultado = {};
  await Promise.all([...usados].map(async (nome) => {
    const chave = new Request(`${location.origin}/__fotos/${nome}?v=${lotes[nome] || 0}`);
    try {
      const guardado = await cache?.match(chave);
      let texto = guardado ? await guardado.text() : null;
      if (!texto) {
        texto = await lerJsonRest(`fotos/${nome}`);
        if (texto && cache) {
          // tira as versões antigas deste pacote e guarda a nova
          for (const k of await cache.keys()) if (k.url.includes(`/__fotos/${nome}?`)) await cache.delete(k);
          await cache.put(chave, new Response(texto));
        }
      }
      resultado[nome] = texto ? JSON.parse(texto) : {};
    } catch {
      resultado[nome] = {};
    }
  }));
  return resultado;
}

// Estado do painel do dono (só usado em admin.html)
const painel = {
  lotes: {},          // nome do pacote → versão (vai junto no cardapio/atual)
  fotos: {},          // nome do pacote → { idDoItem: dataURL }
  loteDoItem: {},     // idDoItem → nome do pacote
  bancoVazio: false,  // cardapio/atual ainda não existe
};

const tamanhoLote = (nome) => JSON.stringify(painel.fotos[nome] || {}).length;

async function gravarLote(nome) {
  const { fs, db } = await firebase();
  const ref = fs.doc(db, "fotos", nome);
  if (!Object.keys(painel.fotos[nome] || {}).length) {
    await fs.deleteDoc(ref);
    delete painel.fotos[nome];
    delete painel.lotes[nome];
    return;
  }
  await fs.setDoc(ref, { json: JSON.stringify(painel.fotos[nome]), atualizado: fs.serverTimestamp() });
  painel.lotes[nome] = Date.now();
}

function erroBanco(erro) {
  if (erro?.code === "permission-denied") {
    return new Error("Este usuário não tem permissão para alterar o cardápio. "
      + "Confira se o UID dele está nas regras do Firestore (veja o código no rodapé do painel).");
  }
  return erro instanceof Error ? erro : new Error("Não foi possível salvar.");
}

const fonteFirebase = {
  tipo: "firebase",

  async carregar({ admin = false } = {}) {
    if (admin) return this.carregarPainel();
    let texto = null;
    try {
      texto = await lerJsonRest("cardapio/atual");
      if (texto) localStorage.setItem(CHAVE_COPIA, texto);
      else localStorage.removeItem(CHAVE_COPIA);
    } catch {
      texto = localStorage.getItem(CHAVE_COPIA); // sem sinal: última versão vista
    }
    if (!texto) return normalizar(await lerArquivo()); // banco ainda vazio
    const dados = JSON.parse(texto);
    const usados = new Set(dados.itens.map((i) => i.foto).filter((f) => f?.startsWith(PREFIXO_LOTE)).map((f) => f.slice(PREFIXO_LOTE.length)));
    if (usados.size) {
      const fotos = await lerLotesPublico(dados.lotes || {}, usados);
      for (const it of dados.itens) {
        if (it.foto?.startsWith(PREFIXO_LOTE)) it.foto = fotos[it.foto.slice(PREFIXO_LOTE.length)]?.[it.id] || "";
      }
    }
    return normalizar(dados);
  },

  async carregarPainel() {
    const { fs, db } = await firebase();
    const snap = await fs.getDoc(fs.doc(db, "cardapio", "atual"));
    let dados;
    if (snap.exists()) {
      dados = JSON.parse(snap.data().json);
      painel.bancoVazio = false;
    } else {
      dados = await lerArquivo();
      painel.bancoVazio = true;
    }
    painel.lotes = { ...(dados.lotes || {}) };
    painel.fotos = {};
    painel.loteDoItem = {};
    await Promise.all(Object.keys(painel.lotes).map(async (nome) => {
      const s = await fs.getDoc(fs.doc(db, "fotos", nome));
      painel.fotos[nome] = s.exists() ? JSON.parse(s.data().json) : {};
    }));
    for (const it of dados.itens || []) {
      if (it.foto?.startsWith(PREFIXO_LOTE)) {
        const nome = it.foto.slice(PREFIXO_LOTE.length);
        painel.loteDoItem[it.id] = nome;
        it.foto = painel.fotos[nome]?.[it.id] || "";
      }
    }
    return normalizar(dados);
  },

  bancoVazio() { return painel.bancoVazio; },

  /** Grava o cardápio inteiro em cardapio/atual (1 escrita). */
  async gravarTudo(dados) {
    const { fs, db } = await firebase();
    try {
      // Fotos que ninguém usa mais (item excluído ou foto trocada) saem dos pacotes
      const usados = {};
      for (const it of dados.itens) if (painel.loteDoItem[it.id] && it.foto?.startsWith("data:")) usados[it.id] = painel.loteDoItem[it.id];
      for (const nome of Object.keys(painel.fotos)) {
        const sobras = Object.keys(painel.fotos[nome]).filter((id) => usados[id] !== nome);
        if (sobras.length) {
          sobras.forEach((id) => delete painel.fotos[nome][id]);
          await gravarLote(nome);
        }
      }
      const itens = dados.itens.map((it) => {
        const copia = { ...it };
        if (usados[it.id]) copia.foto = PREFIXO_LOTE + usados[it.id];
        else if (copia.foto?.startsWith("data:")) copia.foto = ""; // não deveria acontecer
        return copia;
      });
      const conteudo = { restaurante: dados.restaurante, categorias: dados.categorias, itens, lotes: painel.lotes };
      await fs.setDoc(fs.doc(db, "cardapio", "atual"), { json: JSON.stringify(conteudo), atualizado: fs.serverTimestamp() });
      painel.bancoVazio = false;
    } catch (erro) {
      throw erroBanco(erro);
    }
  },

  /** Guarda a foto num pacote do Firestore e devolve o endereço para mostrar na tela. */
  async enviarFoto(blob, idItem) {
    const foto = await blobParaDataURL(blob);
    if (foto.length > LIMITE_LOTE / 2) throw new Error("Esta foto ficou grande demais. Tente outra.");
    try {
      const antigo = painel.loteDoItem[idItem];
      if (antigo) delete painel.fotos[antigo][idItem];
      // Prefere o mesmo pacote; senão, o primeiro com espaço; senão, um pacote novo
      let nome = antigo && tamanhoLote(antigo) + foto.length <= LIMITE_LOTE ? antigo
        : Object.keys(painel.fotos).find((n) => tamanhoLote(n) + foto.length <= LIMITE_LOTE);
      if (!nome) {
        let n = 1;
        while (painel.fotos[`lote-${n}`]) n++;
        nome = `lote-${n}`;
        painel.fotos[nome] = {};
      }
      painel.fotos[nome][idItem] = foto;
      await gravarLote(nome);
      if (antigo && antigo !== nome) await gravarLote(antigo);
      painel.loteDoItem[idItem] = nome;
      return foto;
    } catch (erro) {
      throw erroBanco(erro);
    }
  },

  async entrar(email, senha) {
    const { auth, a } = await firebase();
    try {
      await auth.signInWithEmailAndPassword(a, email, senha);
    } catch (erro) {
      throw new Error(erroLogin(erro));
    }
  },
  async sair() {
    const { auth, a } = await firebase();
    await auth.signOut(a);
  },
  async usuario() {
    const u = await usuarioAtual();
    return u ? { email: u.email, uid: u.uid } : null;
  },
};

export const fonte = usandoBanco ? fonteFirebase : fonteLocal;
