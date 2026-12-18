// Funções pequenas usadas pelo cardápio e pelo painel.

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function dinheiro(valor) {
  return moeda.format(Number(valor) || 0);
}

/** Escapa texto para inserir com segurança em HTML. */
export function esc(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Remove acentos e caixa, para busca. */
export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function slug(texto) {
  return normalizar(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}

/** Preços válidos de um item (ignora variações sem valor). */
export function precosValidos(item) {
  return (item.precos || []).filter((p) => p && p.valor !== null && p.valor !== "" && !isNaN(Number(p.valor)));
}

export const SELOS = {
  "mais-pedido": { texto: "Mais pedido", icone: "brasa" },
  "novidade": { texto: "Novidade", icone: "brilho" },
  "da-casa": { texto: "Da casa", icone: "estrela" },
  "sem-alcool": { texto: "0% álcool", icone: "zero" },
  "picante": { texto: "Picante", icone: "pimenta" },
  "vegetariano": { texto: "Vegetariano", icone: "folha" },
};

/**
 * Reduz e recorta uma imagem (File) para 4:3, devolvendo um Blob WEBP/JPEG.
 * Fotos de celular têm vários MB; isso as deixa com ~80 KB.
 */
export async function prepararFoto(arquivo, largura = 960, altura = 720) {
  const bitmap = await createImageBitmap(arquivo);
  const alvo = largura / altura;
  let { width: w, height: h } = bitmap;
  let sx = 0, sy = 0;
  if (w / h > alvo) { const nw = h * alvo; sx = (w - nw) / 2; w = nw; }
  else { const nh = w / alvo; sy = (h - nh) / 2; h = nh; }
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d").drawImage(bitmap, sx, sy, w, h, 0, 0, largura, altura);
  const tipo = canvas.toDataURL("image/webp").startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
  return new Promise((ok) => canvas.toBlob(ok, tipo, 0.8));
}

export function blobParaDataURL(blob) {
  return new Promise((ok, erro) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result);
    leitor.onerror = erro;
    leitor.readAsDataURL(blob);
  });
}
