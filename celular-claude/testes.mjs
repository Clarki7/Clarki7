// Testes que não dependem de celular: node --test testes.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { aspas } from "./adb.mjs";
import { codificar, decodificar, reduzir } from "./png.mjs";
import { appBloqueado, caminhoNoCelular, motivoParaConfirmar } from "./regras.mjs";
import { appsEmUso, descrever, elementoEm, lerElementos, nomear, procurar, rotulo } from "./tela.mjs";

const XML = `<?xml version='1.0'?><hierarchy rotation="0"><node text="" class="android.widget.FrameLayout" content-desc="" clickable="false" password="false" bounds="[0,0][1000,2000]">
<node text="" class="android.widget.Button" content-desc="" clickable="true" password="false" bounds="[0,100][500,200]"><node text="Enviar &amp; sair" class="android.widget.TextView" content-desc="" clickable="false" password="false" bounds="[10,110][200,190]" /></node>
<node text="segredo" class="android.widget.EditText" content-desc="" clickable="true" focused="true" password="true" bounds="[0,300][500,400]" />
</node></hierarchy>UI hierchary dumped to: /dev/tty`;

test("lê os elementos, une o texto do filho ao botão e oculta senhas", () => {
  const e = lerElementos(XML);
  assert.equal(rotulo(elementoEm(e, 300, 150)), "Enviar & sair");
  assert.equal(elementoEm(e, 900, 1900), null);
  const achados = procurar(e, "enviar & sair");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].clicavel, true);
  const linhas = descrever(e, 2).join("\n");
  assert.match(linhas, /^\(125, 75\) "Enviar & sair" \[tocável\]/m);
  assert.match(linhas, /sem identificação \[tocável, campo de senha, em foco\]/);
  assert.equal(nomear(elementoEm(e, 100, 350)), "campo de senha");
  assert.doesNotMatch(linhas, /segredo/);
  assert.equal(lerElementos("ERROR: could not get idle state."), null);
});

test("identifica os apps em uso, inclusive em tela dividida", () => {
  const s = `  mResumedActivity: ActivityRecord{a1 u0 com.whatsapp/.Main t5}\n topResumedActivity=ActivityRecord{b2 u0 com.itau/com.itau.X t6}\n  mCurrentFocus=Window{c3 u0 com.itau/com.itau.X}`;
  assert.deepEqual(appsEmUso(s), ["com.whatsapp", "com.itau"]);
  assert.deepEqual(appsEmUso("  mCurrentFocus=null"), []);
});

test("bloqueia o app do Claude, bancos e a lista extra", () => {
  for (const p of ["com.anthropic.claude", "com.itau", "com.qualquer.BancoNovo"]) assert.ok(appBloqueado(p), p);
  assert.ok(appBloqueado("com.meu.app", ["com.meu.app"]));
  assert.ok(!appBloqueado("com.whatsapp"));
});

test("exige confirmação para ações com efeito, alvos sem nome e configurações", () => {
  for (const r of ["Enviar", "Pagar R$ 50", "Excluir conversa", "Permitir", "OK", "Send"]) assert.ok(motivoParaConfirmar(["com.x"], r), r);
  assert.ok(motivoParaConfirmar(["com.x"], ""));
  assert.ok(motivoParaConfirmar(["com.android.settings"], "Wi-Fi"));
  for (const r of ["Contar", "Conversas", "Pesquisar", "Configurações"]) assert.equal(motivoParaConfirmar(["com.x"], r), null, r);
});

test("restringe os caminhos à memória compartilhada", () => {
  assert.equal(caminhoNoCelular("/sdcard//DCIM"), "/sdcard/DCIM");
  for (const c of ["/data/data", "/sdcard/../data", "/sdcardx", "sdcard/a", "/sdcard/a\nb"]) assert.throws(() => caminhoNoCelular(c), c);
});

test("protege valores enviados ao shell", () => assert.equal(aspas("a'; rm -rf /"), `'a'\\''; rm -rf /'`));

test("reduz a imagem pela média e mantém o PNG legível", () => {
  const px = Buffer.from([0, 0, 0, 255, 100, 0, 0, 255, 0, 40, 0, 255, 100, 40, 0, 255]);
  const original = { largura: 2, altura: 2, canais: 4, px };
  const volta = decodificar(codificar(original));
  assert.deepEqual(volta.px, px);
  assert.deepEqual([...reduzir(volta, 2).px], [50, 20, 0]);
});
