// Comunicação com o celular pelo adb, a ferramenta oficial do Google.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function localizarAdb() {
  if (process.env.CELULAR_ADB) return process.env.CELULAR_ADB;
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  const pastas = (process.env.PATH ?? process.env.Path ?? "").split(path.delimiter);
  const local = process.env.LOCALAPPDATA;
  if (local) pastas.push(path.join(local, "Microsoft", "WinGet", "Links"), path.join(local, "Android", "Sdk", "platform-tools"));
  pastas.push(path.join(os.homedir(), "Android", "Sdk", "platform-tools"), path.join(os.homedir(), "Library", "Android", "sdk", "platform-tools"));
  return pastas.filter(Boolean).map((p) => path.join(p, exe)).find((p) => fs.existsSync(p));
}

export function adb(args, { espera = 60_000 } = {}) {
  const programa = localizarAdb();
  if (!programa) return Promise.reject(new Error("O adb não está instalado. No Windows: winget install --id Google.PlatformTools -e"));
  return new Promise((ok, falha) => {
    execFile(programa, args, { encoding: "buffer", maxBuffer: 128 * 1024 * 1024, timeout: espera, windowsHide: true }, (erro, saida, err) => {
      if (!erro) return ok(saida);
      const detalhe = `${err}${saida.length < 4000 ? saida : ""}`.trim();
      falha(new Error(erro.killed ? `O celular não respondeu em ${espera / 1000} s.` : detalhe || erro.message));
    });
  });
}

/** Protege um valor para o shell do Android, que reinterpreta tudo o que recebe. */
export const aspas = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;

export async function listarDispositivos() {
  const linhas = (await adb(["devices", "-l"])).toString().split(/\r?\n/).slice(1);
  return linhas.map((l) => l.match(/^(\S+)\s+(device|unauthorized|offline|\S+)(.*)$/)).filter(Boolean)
    .map(([, serial, estado, resto]) => ({ serial, estado, modelo: resto.match(/model:(\S+)/)?.[1]?.replace(/_/g, " ") ?? "" }));
}

export async function escolherDispositivo() {
  const todos = await listarDispositivos();
  const fixo = process.env.CELULAR_SERIAL;
  const prontos = todos.filter((d) => d.estado === "device" && (!fixo || d.serial === fixo));
  if (prontos.length === 1) return prontos[0];
  if (prontos.length > 1) {
    // O mesmo aparelho aparece duas vezes quando está no cabo e no Wi-Fi ao mesmo tempo.
    const ids = await Promise.all(prontos.map(async (d) => (await adb(["-s", d.serial, "shell", "getprop ro.serialno"])).toString().trim()));
    if (ids[0] && new Set(ids).size === 1) return prontos[0];
    throw new Error(`Há mais de um aparelho conectado (${prontos.map((d) => `${d.modelo} ${d.serial}`).join("; ")}). Defina CELULAR_SERIAL com o desejado.`);
  }
  if (fixo) throw new Error(`O aparelho ${fixo}, definido em CELULAR_SERIAL, não está conectado.`);
  if (todos.some((d) => d.estado === "unauthorized"))
    throw new Error('O celular está conectado, mas não autorizou este computador. Desbloqueie a tela e aceite "Permitir depuração USB".');
  if (todos.length) throw new Error(`Celular detectado, mas indisponível (${todos[0].estado}). Reconecte o cabo ou o Wi-Fi.`);
  throw new Error("Nenhum celular conectado. Ligue o cabo USB ou refaça a conexão por Wi-Fi.");
}

/** Conexão com um aparelho escolhido. */
export async function conectar() {
  const d = await escolherDispositivo();
  const base = ["-s", d.serial];
  return {
    ...d,
    adb: (args, op) => adb([...base, ...args], op),
    shell: async (comando, op) => (await adb([...base, "shell", comando], op)).toString().replace(/\r\n/g, "\n"),
    binario: (comando, op) => adb([...base, "exec-out", comando], op),
  };
}
