// Conta da mesa inteira, para o painel do garçom.
//
// Cada celular tem a sua comanda, então a conta que um cliente pede traz só o que saiu daquele
// celular. Aqui a mesa é somada: tudo o que foi pedido (por qualquer celular) menos o que já foi
// pago. Nada a mais é gravado no banco: a soma sai da própria lista de pedidos do painel.
//
// "Mesa paga" grava uma conta do tipo normal, já paga, com o que faltava cobrar (OBS_FECHAMENTO).
// É ela que zera a mesa para os próximos clientes.

export const OBS_FECHAMENTO = "Mesa fechada pelo garçom (valor sem os 10%)";
export const TAXA = 0.1;

export const ehConta = (p) => p.tipo === "conta";
export const ehFechamento = (p) => ehConta(p) && p.obs === OBS_FECHAMENTO;
/** O fechamento nasce "novo" e vira "pago" em seguida: nesse meio-tempo não aparece no painel. */
export const escondido = (p) => ehFechamento(p) && p.status === "novo";
export const somar = (linhas) => linhas.reduce((s, l) => s + l.valor * l.qtd, 0);

const chave = (l) => `${l.id}|${l.rotulo || ""}`;
const contaAberta = (p) => ehConta(p) && ["novo", "recebido"].includes(p.status) && !ehFechamento(p);

/** Tira o item das linhas mais antigas e devolve quantas unidades não achou. */
function tirar(linhas, item) {
  let falta = Number(item.qtd) || 0;
  const k = chave(item);
  for (const l of linhas) {
    if (!falta) break;
    if (l.chave !== k || !l.qtd) continue;
    const n = Math.min(l.qtd, falta);
    l.qtd -= n;
    falta -= n;
  }
  return falta;
}

/** Junta linhas iguais (mesmo prato, tamanho e preço) para mostrar e para gravar. */
function juntar(linhas) {
  const mapa = new Map();
  for (const l of linhas) {
    if (!l.qtd) continue;
    const k = `${l.chave}|${l.valor}`;
    if (mapa.has(k)) mapa.get(k).qtd += l.qtd;
    else mapa.set(k, { id: l.id, nome: l.nome, rotulo: l.rotulo, valor: l.valor, qtd: l.qtd });
  }
  return [...mapa.values()];
}

/**
 * Situação de cada mesa: Map(numero → {
 *   mesa, itens (tudo em aberto), subtotal, pedidos (quantos pedidos em aberto),
 *   contas (contas pedidas e ainda não pagas),
 *   fora (itens em aberto que não estão em nenhuma conta pedida), foraSubtotal,
 *   jaPago (Map id da conta → valor dela que já consta como pago em outra conta)
 * })
 */
export function mesasAbertas(lista) {
  const mesas = new Map();
  const eventos = lista
    .filter((p) => p.status !== "cancelado")
    .sort((a, b) => a.criado - b.criado || ehConta(a) - ehConta(b));

  for (const p of eventos) {
    if (!mesas.has(p.mesa)) mesas.set(p.mesa, { mesa: p.mesa, linhas: [], contas: [] });
    const m = mesas.get(p.mesa);
    if (!ehConta(p)) {
      for (const l of p.itens || []) {
        m.linhas.push({ chave: chave(l), id: l.id, nome: l.nome, rotulo: l.rotulo || "", valor: Number(l.valor) || 0, qtd: Number(l.qtd) || 0, pedido: p.id });
      }
    } else if (p.status === "pago") {
      // Uma conta paga só quita o que foi pedido antes dela
      for (const l of p.itens || []) tirar(m.linhas, l);
      m.linhas = m.linhas.filter((l) => l.qtd > 0);
    } else if (contaAberta(p)) {
      m.contas.push(p);
    }
  }

  for (const m of mesas.values()) {
    const livre = m.linhas.map((l) => ({ ...l }));
    m.jaPago = new Map();
    for (const c of m.contas) {
      let faltou = 0;
      for (const l of c.itens || []) faltou += tirar(livre, l) * (Number(l.valor) || 0);
      m.jaPago.set(c.id, faltou);
    }
    m.itens = juntar(m.linhas);
    m.subtotal = somar(m.itens);
    m.pedidos = new Set(m.linhas.map((l) => l.pedido)).size;
    m.fora = juntar(livre);
    m.foraSubtotal = somar(m.fora);
    delete m.linhas;
  }
  return mesas;
}
