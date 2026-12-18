// Ícones de linha da casa, no mesmo traço da logo (no lugar dos emojis, que mudam
// de desenho em cada celular). Todos em 24×24, só contorno, na cor do texto.
const TRACOS = {
  // categorias
  brasa: '<path d="M12 21a5.600 5.600 0 0 1-5.600-5.600c0-3.400 3-5 3.600-8.400.200-1.200.100-2.500-.200-3.900 3.900 2 7.800 6.400 7.800 12.300A5.600 5.600 0 0 1 12 21z"/><path d="M12 21a2.300 2.300 0 0 1-2.300-2.300c0-1.500 1.300-2.200 2.300-3.900 1 1.700 2.300 2.400 2.300 3.900A2.300 2.300 0 0 1 12 21z"/>',
  espeto: '<path d="M3.500 20.500l2.200-2.200M18.300 5.700l2.200-2.200"/><path d="M8.300 13.100l2.600 2.600-2.600 2.600-2.600-2.600zM12 9.400l2.600 2.600-2.600 2.600-2.600-2.600zM15.700 5.700l2.600 2.600-2.600 2.600-2.600-2.600z"/>',
  fritas: '<path d="M6.500 11.500l1.400 9h8.200l1.400-9z"/><path d="M9.300 11.500L7.500 5.500M12 11.500V3.800M14.700 11.500l1.800-6"/>',
  panela: '<path d="M5 10.500h14v4.500a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M5 12.500H3M19 12.500h2M7.500 10.500a4.500 3.500 0 0 1 9 0M12 5.500V7"/>',
  tigela: '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9.500 20.500h5M9.500 8.500c0-1.500 1.500-1.500 1.500-3M13.500 8.500c0-1.500 1.500-1.500 1.500-3"/>',
  sobremesa: '<path d="M5.500 10h13a6.500 6 0 0 1-13 0z"/><path d="M12 16v4.500M8.500 20.500h7M8 10a4 4 0 0 1 8 0"/><circle cx="12" cy="4.200" r="1.200"/>',
  cerveja: '<path d="M6 8.500h9V19a1.500 1.500 0 0 1-1.500 1.500h-6A1.500 1.500 0 0 1 6 19z"/><path d="M15 11h1.500a2.500 2.500 0 0 1 2.500 2.500v1a2.500 2.500 0 0 1-2.500 2.500H15M6 8.500a2.500 2.500 0 0 1 2-4 3.200 3.200 0 0 1 5.500 0 2.300 2.300 0 0 1 1.500 4M9 12v5M12 12v5"/>',
  drink: '<path d="M4.500 5.500h15l-7.500 8z"/><path d="M12 13.500v7M8.500 20.500h7M14.500 9.500l3.500-6"/>',
  copo: '<path d="M7 9.500h10l-1 11H8z"/><path d="M6 9.500h12M12 9.500V4.800l3-1.300"/>',
  gota: '<path d="M12 3.500c3 3.700 5.500 6.500 5.500 9.800a5.500 5.500 0 0 1-11 0c0-3.300 2.500-6.100 5.500-9.800z"/><path d="M9.300 14a2.800 2.800 0 0 0 2.200 2.600"/>',
  dose: '<path d="M7.500 5h9l-1.200 14.500H8.700z"/><path d="M8.100 11.500h7.800"/>',
  prato: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.800"/>',
  // selos
  estrela: '<path d="M12 3.800l2.500 5.100 5.600.800-4.100 4 1 5.600-5-2.700-5 2.700 1-5.600-4.100-4 5.600-.800z"/>',
  brilho: '<path d="M11 6c.600 4.200 2.300 5.900 6.500 6.500-4.200.600-5.900 2.300-6.500 6.500-.600-4.200-2.300-5.900-6.500-6.500C8.700 11.900 10.400 10.200 11 6z"/><path d="M18.500 3.500v3.400M16.800 5.200h3.400"/>',
  zero: '<circle cx="12" cy="12" r="8"/><path d="M6.400 6.400l11.200 11.200"/>',
  pimenta: '<path d="M7.500 8c5.800.200 10.700 4.200 11.700 11.500C13.500 19 8.700 15.300 7.500 8z"/><path d="M7.500 8c-.300-1.800.200-3.200 1.500-4.300"/>',
  folha: '<path d="M5 19C5 10.500 10 5.500 19 5c.500 9-4.500 14-13 14z"/><path d="M5 19l8.500-8.500"/>',
  // avisos e ações
  pin: '<path d="M12 21s-6-5.600-6-10.500a6 6 0 0 1 12 0C18 15.400 12 21 12 21z"/><circle cx="12" cy="10.500" r="2"/>',
  conta: '<path d="M7 3.500h10v17l-2-1.300-1.500 1.300-1.500-1.300-1.500 1.300-1.500-1.300-2 1.300z"/><path d="M9.500 8h5M9.500 11.500h5M9.500 15h3"/>',
  nota: '<path d="M5 5.500h14v10h-9l-4 3.500v-3.500H5z"/><path d="M8.500 9h7M8.500 12h4.500"/>',
  cartao: '<rect x="3.500" y="6" width="17" height="12" rx="1.800"/><path d="M3.500 10h17M7 14.500h3"/>',
  sino: '<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 2h-14zM10.500 20.800a1.600 1.600 0 0 0 3 0M12 5.500V4"/>',
  "sino-mudo": '<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 2h-14zM10.500 20.800a1.600 1.600 0 0 0 3 0M12 5.500V4M4.500 4.500l15 16"/>',
  sol: '<circle cx="12" cy="12" r="3.800"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.800 12H21M5.600 5.600l1.600 1.600M16.800 16.800l1.600 1.600M5.600 18.400l1.600-1.600M16.800 7.200l1.600-1.600"/>',
  alerta: '<path d="M12 4.500l8.500 15h-17z"/><path d="M12 10v4.500M12 17v.200"/>',
  camera: '<path d="M4 8.500h3.500L9 6h6l1.500 2.500H20v10H4z"/><circle cx="12" cy="13" r="3.200"/>',
};

/** Ícones que o dono pode escolher para uma categoria (nome técnico, nome na tela). */
export const ICONES_CATEGORIA = [
  ["brasa", "Brasa"], ["espeto", "Espeto"], ["fritas", "Porção"], ["panela", "Panela"], ["tigela", "Tigela"],
  ["sobremesa", "Sobremesa"], ["cerveja", "Cerveja"], ["drink", "Drink"], ["copo", "Copo"], ["gota", "Gota"],
  ["dose", "Dose"], ["prato", "Prato"], ["estrela", "Estrela"], ["folha", "Folha"], ["pimenta", "Pimenta"],
];

// Categorias antigas guardam um emoji no campo "icone": cada um vira o ícone correspondente.
const DE_EMOJI = {
  "🔥": "brasa", "🍢": "espeto", "🍟": "fritas", "🍲": "panela", "🍚": "tigela", "🍮": "sobremesa",
  "🍺": "cerveja", "🍹": "drink", "🥤": "copo", "💧": "gota", "🥃": "dose", "🍽": "prato",
};

/** Nome do ícone a partir do que está salvo na categoria (nome novo ou emoji antigo). */
export function nomeIcone(valor) {
  const v = String(valor || "").replace(/\uFE0F/g, "").trim();
  return TRACOS[v] ? v : DE_EMOJI[v] || "prato";
}

/** SVG do ícone, para colocar dentro de um texto ou botão. */
export function icone(nome, classe = "") {
  return `<svg class="ic${classe ? " " + classe : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${TRACOS[nome] || TRACOS.prato}</svg>`;
}
