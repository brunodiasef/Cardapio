// Gera supabase/seed.sql a partir de data/menu.json.
// Uso: node scripts/gerar-seed.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const menu = JSON.parse(readFileSync(join(raiz, "data/menu.json"), "utf8"));

const txt = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const num = (v) => (v === null || v === undefined ? "null" : Number(v));
const bool = (v) => (v ? "true" : "false");
const arr = (a) => `array[${(a || []).map(txt).join(",")}]::text[]`;

const r = menu.restaurante;
let sql = `-- Gerado por scripts/gerar-seed.mjs a partir de data/menu.json. Não edite à mão.
begin;

insert into restaurante (id, nome, subtitulo, instagram, whatsapp, endereco, horario, mapa, aviso)
values (1, ${txt(r.nome)}, ${txt(r.subtitulo)}, ${txt(r.instagram)}, ${txt(r.whatsapp)}, ${txt(r.endereco)}, ${txt(r.horario)}, ${txt(r.mapa)}, ${txt(r.aviso)})
on conflict (id) do update set nome = excluded.nome, subtitulo = excluded.subtitulo, instagram = excluded.instagram,
  whatsapp = excluded.whatsapp, endereco = excluded.endereco, horario = excluded.horario, mapa = excluded.mapa, aviso = excluded.aviso;

insert into categorias (id, nome, descricao, icone, ordem, dia_semana, layout, ativo) values
`;
sql += menu.categorias
  .map((c, i) => `  (${txt(c.id)}, ${txt(c.nome)}, ${txt(c.descricao || "")}, ${txt(c.icone || "")}, ${i}, ${num(c.dia_semana)}, ${txt(c.layout || "grande")}, true)`)
  .join(",\n");
sql += `
on conflict (id) do update set nome = excluded.nome, descricao = excluded.descricao, icone = excluded.icone,
  ordem = excluded.ordem, dia_semana = excluded.dia_semana, layout = excluded.layout;

insert into itens (id, categoria, nome, descricao, foto, precos, selos, destaque, disponivel, ordem, conferir) values
`;
sql += menu.itens
  .map((it, i) => `  (${txt(it.id)}, ${txt(it.categoria)}, ${txt(it.nome)}, ${txt(it.descricao || "")}, ${txt(it.foto || `img/itens/${it.id}.webp`)}, ${txt(JSON.stringify(it.precos || []))}::jsonb, ${arr(it.selos)}, ${bool(it.destaque)}, ${bool(it.disponivel !== false)}, ${i}, ${txt(it.conferir)})`)
  .join(",\n");
sql += `
on conflict (id) do nothing;

commit;
`;

writeFileSync(join(raiz, "supabase/seed.sql"), sql);
console.log(`supabase/seed.sql: ${menu.categorias.length} categorias, ${menu.itens.length} itens`);
