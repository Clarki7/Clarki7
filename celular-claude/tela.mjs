// Interpretação da tela: elementos visíveis e apps em primeiro plano.

const ENTIDADES = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };
const texto = (s = "") =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(lt|gt|quot|apos|amp);/g, (e) => ENTIDADES[e]).replace(/\s+/g, " ").trim();

/** Converte o XML do `uiautomator dump` em uma lista de elementos com hierarquia. */
export function lerElementos(xml) {
  if (!xml.includes("<hierarchy")) return null;
  const todos = [];
  const pilha = [];
  for (const [marca, atributos, fim] of xml.matchAll(/<node\b((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>|<\/node>/g)) {
    if (marca === "</node>") {
      pilha.pop();
      continue;
    }
    const a = Object.fromEntries([...atributos.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const [x1, y1, x2, y2] = (a.bounds?.match(/-?\d+/g) ?? [0, 0, 0, 0]).map(Number);
    const senha = a.password === "true";
    const no = {
      proprio: [senha ? "" : texto(a.text), texto(a["content-desc"])].filter((t, i, l) => t && l.indexOf(t) === i).join(" · "),
      senha, x1, y1, x2, y2, filhos: [], pai: pilha.at(-1),
      clicavel: a.clickable === "true" || a["long-clickable"] === "true",
      editavel: /EditText$/.test(a.class ?? ""), focado: a.focused === "true", marcado: a.checked === "true",
      rolavel: a.scrollable === "true",
    };
    pilha.at(-1)?.filhos.push(no);
    todos.push(no);
    if (!fim) pilha.push(no);
  }
  return todos;
}

/** Texto do elemento somado ao dos filhos, já que muitos botões guardam o texto em um filho. */
export function rotulo(no) {
  const partes = [no.proprio, ...no.filhos.map(rotulo)].filter(Boolean);
  return [...new Set(partes)].join(" · ");
}

/** Nome usado para decidir se o toque exige confirmação. Tocar em um campo só o seleciona, qualquer que seja o conteúdo. */
export const nomear = (no) => (no.senha ? "campo de senha" : no.editavel ? "campo de texto" : rotulo(no));

const contem = (n, x, y) => x >= n.x1 && x < n.x2 && y >= n.y1 && y < n.y2;
const area = (n) => (n.x2 - n.x1) * (n.y2 - n.y1);
export const centro = (n) => [Math.round((n.x1 + n.x2) / 2), Math.round((n.y1 + n.y2) / 2)];

/** O que de fato recebe o toque naquele ponto: o menor elemento clicável que o contém. */
export function elementoEm(elementos, x, y) {
  return elementos.filter((n) => n.clicavel && contem(n, x, y)).sort((a, b) => area(a) - area(b))[0] ?? null;
}

/** Procura por texto: primeiro igualdade, depois trecho. Exige um resultado único. */
export function procurar(elementos, alvo) {
  const q = alvo.trim().toLowerCase();
  const visiveis = elementos.filter((n) => n.proprio && area(n) > 0);
  const partes = (n) => n.proprio.toLowerCase().split(" · ");
  let achados = visiveis.filter((n) => partes(n).includes(q) || n.proprio.toLowerCase() === q);
  if (!achados.length) achados = visiveis.filter((n) => n.proprio.toLowerCase().includes(q));
  // Um botão e o texto dentro dele contam como um só alvo.
  const alvos = new Set(achados.map((n) => {
    let p = n;
    while (p && !p.clicavel) p = p.pai;
    return p ?? n;
  }));
  return [...alvos];
}

/** Lista enxuta para o modelo, nas coordenadas da imagem reduzida. */
export function descrever(elementos, fator) {
  const linhas = [];
  for (const n of elementos) {
    if (area(n) <= 0) continue;
    const nome = n.clicavel ? rotulo(n) : n.proprio;
    if (!nome && !n.clicavel && !n.editavel && !n.senha) continue;
    // Evita repetir o texto que já apareceu no botão que o contém.
    let p = n.pai;
    while (p && !p.clicavel) p = p.pai;
    if (!n.clicavel && !n.editavel && p) continue;
    const [x, y] = centro(n);
    const marcas = [n.clicavel && "tocável", n.senha ? "campo de senha" : n.editavel && "campo de texto", n.focado && "em foco", n.marcado && "marcado"].filter(Boolean);
    linhas.push(`(${Math.round(x / fator)}, ${Math.round(y / fator)}) ${nome ? JSON.stringify(nome.slice(0, 200)) : "sem identificação"}${marcas.length ? ` [${marcas.join(", ")}]` : ""}`);
  }
  return linhas;
}

/** Apps em primeiro plano, a partir do dumpsys. Em tela dividida pode haver mais de um. */
export function appsEmUso(saida) {
  const pacotes = [...saida.matchAll(/(?:ResumedActivity|mCurrentFocus)\S*\s*[^\n]*?\bu\d+ ([\w.]+)\//g)].map((m) => m[1]);
  return [...new Set(pacotes)];
}
