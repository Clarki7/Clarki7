// Regras de proteção: o que o Claude nunca vê, e o que sempre exige a sua confirmação.

/** Apps em que o Claude não vê a tela, não toca e não digita. */
export const APPS_BLOQUEADOS = [
  // O próprio app do Claude: sem isto, ele poderia aprovar os próprios pedidos de confirmação.
  "com.anthropic.claude",
  // Bancos, carteiras e investimentos
  "com.nu.production", "com.itau", "br.com.bb.android", "com.bradesco", "br.com.gabba.Caixa",
  "br.gov.caixa.tem", "com.santander.app", "br.com.intermedium", "com.c6bank.app", "com.picpay",
  "com.mercadopago.wallet", "br.com.uol.ps.myaccount", "br.com.neon", "com.btg.pactual.banking",
  "br.com.xp.carteira", "com.paypal.android.p2pmobile", "com.google.android.apps.walletnfcrel",
  // Senhas, autenticação e identidade
  "com.google.android.apps.authenticator2", "com.azure.authenticator", "com.x8bit.bitwarden",
  "com.onepassword.android", "com.lastpass.lpandroid", "br.gov.meugovbr",
];

// Alcança apps que não estão na lista, como "br.com.bancoxyz".
const BLOQUEIO_POR_NOME = /banco|bank|wallet|authenticator|password/i;

/** Apps em que todo toque exige confirmação, qualquer que seja o botão. */
const APPS_SENSIVEIS = /^com\.android\.settings$|packageinstaller|permissioncontroller|^com\.android\.vending$/;

const PALAVRAS_SENSIVEIS = new RegExp(
  "\\b(" + [
    "envi(ar|e)", "send", "pagar", "pagamento", "pay", "pix", "transferir", "transfer", "comprar", "compra", "buy", "purchase",
    "assinar", "subscribe", "exclu(ir|a)", "apagar", "delet(ar|e)", "remov(er|e)", "discard", "descartar", "limpar", "clear",
    "erase", "reset", "redefinir", "restaurar", "confirm(ar|o|e)?", "concordo", "aceit(ar|o)", "accept", "agree",
    "permitir", "allow", "autorizar", "aprovar", "approve", "sim", "yes", "ok", "publicar", "publish", "postar", "post",
    "compartilhar", "share", "ligar", "call", "chamada", "desinstalar", "uninstall", "instalar", "install", "bloquear", "block",
    "sair", "sign out", "log ?out", "encaminhar", "forward", "responder", "reply", "finalizar", "checkout", "submit",
  ].join("|") + ")\\b",
  "i",
);

export function appBloqueado(pacote, extras = []) {
  return APPS_BLOQUEADOS.includes(pacote) || extras.includes(pacote) || BLOQUEIO_POR_NOME.test(pacote);
}

/** Devolve o motivo pelo qual o toque exige confirmação, ou null se for um toque comum. */
export function motivoParaConfirmar(pacotes, rotulo) {
  const sensivel = pacotes.find((p) => APPS_SENSIVEIS.test(p));
  if (sensivel) return `o app em uso (${sensivel}) altera configurações ou permissões`;
  if (!rotulo) return "não consegui identificar o que existe nesse ponto da tela";
  const achado = rotulo.match(PALAVRAS_SENSIVEIS);
  return achado ? `o botão parece executar uma ação com efeito ("${achado[0]}")` : null;
}

/** Aceita somente a memória compartilhada (fotos, downloads, documentos), sem atalhos para fora dela. */
export function caminhoNoCelular(caminho) {
  const c = String(caminho).replace(/\/+/g, "/");
  if (/[\0\r\n]/.test(c) || c.split("/").includes("..")) throw new Error("Caminho inválido.");
  if (!/^\/(sdcard|storage\/emulated\/0)(\/|$)/.test(c)) throw new Error("Só é permitido acessar arquivos dentro de /sdcard.");
  return c;
}
