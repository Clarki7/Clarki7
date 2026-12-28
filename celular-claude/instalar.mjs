// Confere os requisitos e registra o servidor no Claude Code deste computador.
// Uso: node instalar.mjs            instala
//      node instalar.mjs --remover  desfaz o registro
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adb, listarDispositivos } from "./adb.mjs";

const servidor = path.join(path.dirname(fileURLToPath(import.meta.url)), "servidor.mjs");
const windows = process.platform === "win32";

function claude(...args) {
  // No Windows o `claude` pode ser um .cmd, que só abre pelo shell e precisa de aspas próprias.
  const r = windows
    ? spawnSync(["claude", ...args.map((a) => `"${a}"`)].join(" "), { shell: true, encoding: "utf8" })
    : spawnSync("claude", args, { encoding: "utf8" });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() || r.error?.message || "" };
}
const parar = (m) => { console.error(`✗ ${m}`); process.exit(1); };

if (process.argv.includes("--remover")) {
  const r = claude("mcp", "remove", "--scope", "user", "celular");
  if (!r.ok) parar(r.saida);
  console.log("✓ Registro removido. A pasta do projeto e os arquivos baixados continuam no computador.");
  process.exit(0);
}

const [maior, menor] = process.versions.node.split(".").map(Number);
if (maior < 22 || (maior === 22 && menor < 2)) parar(`Node ${process.versions.node} é antigo. Instale a versão 22.2 ou superior: https://nodejs.org`);
console.log(`✓ Node ${process.versions.node}`);

const versao = claude("--version");
if (!versao.ok) parar("Claude Code não encontrado no terminal. Instale-o e abra um terminal novo.");
console.log(`✓ Claude Code ${versao.saida}`);

try {
  console.log(`✓ ${(await adb(["version"])).toString().split(/\r?\n/)[0]}`);
} catch (e) {
  parar(e.message);
}

if (claude("mcp", "get", "celular").ok) {
  console.log('✓ O servidor "celular" já estava registrado. Para refazer: node instalar.mjs --remover');
} else {
  const r = claude("mcp", "add", "--transport", "stdio", "--scope", "user", "celular", "--", "node", servidor);
  if (!r.ok) parar(`Não consegui registrar: ${r.saida}`);
  console.log('✓ Servidor "celular" registrado no Claude Code');
}

const aparelhos = await listarDispositivos();
if (!aparelhos.length) console.log("! Nenhum celular conectado ainda. Siga o passo 2 do LEIAME.");
for (const d of aparelhos)
  console.log(d.estado === "device" ? `✓ Celular pronto: ${d.modelo || d.serial}` : `! ${d.serial}: ${d.estado}. Desbloqueie o celular e autorize este computador.`);
console.log("\nAbra uma sessão nova do Claude Code e peça: veja a tela do meu celular.");
