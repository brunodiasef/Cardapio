// Firebase carregado só quando precisa (painéis, envio de pedido).
// O cardápio público lê os dados pela API REST (js/dados.js), sem baixar o SDK.
import { FIREBASE_CONFIG } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

export const temFirebase = Boolean(FIREBASE_CONFIG?.projectId);

// Teste no computador com o Firebase Emulator (firestore na 8081, auth na 9099):
// abra http://localhost:8080/?emulador=1 (vale até fechar a aba). Nunca vale no site publicado.
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
if (local && new URLSearchParams(location.search).has("emulador")) sessionStorage.setItem("cardapio:emulador", "1");
export const noEmulador = local && sessionStorage.getItem("cardapio:emulador") === "1";

let pronto;
/** Devolve { fs, auth, db, a }: módulos do Firestore e do Auth, o banco e a autenticação. */
export function firebase() {
  if (!pronto) {
    pronto = Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore.js`),
      import(`${SDK}/firebase-auth.js`),
    ]).then(([{ initializeApp }, fs, auth]) => {
      const app = initializeApp(FIREBASE_CONFIG);
      const db = fs.getFirestore(app), a = auth.getAuth(app);
      if (noEmulador) {
        fs.connectFirestoreEmulator(db, "127.0.0.1", 8081);
        auth.connectAuthEmulator(a, "http://127.0.0.1:9099", { disableWarnings: true });
      }
      return { fs, auth, db, a };
    });
  }
  return pronto;
}

/**
 * Cria a conta de um garçom (e-mail e senha) e devolve o UID dela.
 * Usa uma segunda "instância" do Firebase, só para isso: assim o dono continua logado
 * no painel (criar uma conta normalmente troca o usuário logado para a conta nova).
 */
export async function criarConta(email, senha) {
  const [{ initializeApp, getApps }, auth] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
  ]);
  const app = getApps().find((x) => x.name === "cadastro") || initializeApp(FIREBASE_CONFIG, "cadastro");
  const a = auth.getAuth(app);
  if (noEmulador && !a.emulatorConfig) auth.connectAuthEmulator(a, "http://127.0.0.1:9099", { disableWarnings: true });
  try {
    const { user } = await auth.createUserWithEmailAndPassword(a, email, senha);
    const uid = user.uid;
    await auth.signOut(a);
    return uid;
  } catch (erro) {
    const c = erro?.code || "";
    if (c.includes("email-already-in-use")) throw new Error("Este e-mail já tem uma conta. Use outro e-mail (ou, se for um garçom desligado, ligue de novo na lista).");
    if (c.includes("invalid-email")) throw new Error("E-mail inválido. Confira e tente de novo.");
    if (c.includes("weak-password")) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
    if (c.includes("operation-not-allowed")) throw new Error("O cadastro de contas está desligado no Firebase (Authentication > Configurações).");
    if (c.includes("network")) throw new Error("Sem internet. Confira a conexão e tente de novo.");
    throw new Error("Não foi possível criar a conta. Tente de novo.");
  }
}

/** Espera o Firebase dizer se há alguém logado (ele lembra o login entre visitas). */
export async function usuarioAtual() {
  const { auth, a } = await firebase();
  await a.authStateReady();
  return a.currentUser;
}

/** Mensagens de erro do login em português. */
export function erroLogin(erro) {
  const c = erro?.code || "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "E-mail ou senha incorretos.";
  if (c.includes("too-many-requests")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (c.includes("network")) return "Sem internet. Confira a conexão e tente de novo.";
  return "Não foi possível entrar. Tente de novo.";
}
