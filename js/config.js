// Conexão com o Supabase.
//
// Enquanto estes campos estiverem vazios, o cardápio roda em MODO DEMONSTRAÇÃO:
// lê data/menu.json e as edições do painel ficam salvas só no navegador.
//
// Para ligar o banco de dados, preencha com os dados do projeto
// (Supabase > Project Settings > API). A chave "anon"/"publishable" é pública
// por natureza: a segurança vem das regras (RLS) em supabase/schema.sql.
export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";
