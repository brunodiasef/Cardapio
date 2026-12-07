// Conexão com o Firebase (projeto "pedra-do-elefante-cardapio").
//
// Este objeto é público por natureza (aparece no site de qualquer jeito): quem protege
// os dados são as regras em firebase/firestore.rules. Com ele preenchido:
// - o cardápio é lido do Firestore (cardapio/atual); se o banco ainda estiver vazio,
//   continua vindo de data/menu.json;
// - o painel do dono (admin.html) pede e-mail e senha e grava no Firestore.
// Com null, tudo roda em MODO DEMONSTRAÇÃO (data/menu.json, edições só no navegador).
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBh-7Ef0e1z49TrpWMFPtgKAZoXiRIFe50",
  authDomain: "pedra-do-elefante-cardapio.firebaseapp.com",
  projectId: "pedra-do-elefante-cardapio",
  storageBucket: "pedra-do-elefante-cardapio.firebasestorage.app",
  messagingSenderId: "875494621302",
  appId: "1:875494621302:web:820511c6c6e2fa54d59f57",
};

// Endereço publicado do cardápio: é para onde apontam os QR codes das mesas (qrcodes.html).
// Se o site mudar de endereço, troque aqui e imprima os QR codes de novo.
export const ENDERECO_DO_CARDAPIO = "https://brunodiasef.github.io/Cardapio/";

// Pedidos das mesas direto no painel do garçom (garcom.html).
// Só ligue (true) depois que os UIDs dos garçons estiverem nas regras do Firestore:
// antes disso ninguém conseguiria ver os pedidos. Com false, o pedido vai pelo
// WhatsApp do restaurante (ou pelo modo de teste, em localhost).
export const PEDIDOS_NO_FIREBASE = true;
