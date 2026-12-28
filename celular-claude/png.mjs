// Leitura, redução e gravação de PNG sem dependências externas.
// Cobre o formato que o `screencap` do Android produz: 8 bits, RGB ou RGBA, sem entrelaçamento.
import zlib from "node:zlib";

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function decodificar(png) {
  if (!png.subarray(0, 8).equals(ASSINATURA)) throw new Error("A captura de tela não é um PNG válido.");
  let largura, altura, canais;
  const dados = [];
  for (let p = 8; p < png.length; ) {
    const tamanho = png.readUInt32BE(p);
    const tipo = png.toString("latin1", p + 4, p + 8);
    const corpo = png.subarray(p + 8, p + 8 + tamanho);
    if (tipo === "IHDR") {
      largura = corpo.readUInt32BE(0);
      altura = corpo.readUInt32BE(4);
      canais = { 2: 3, 6: 4 }[corpo[9]];
      if (corpo[8] !== 8 || !canais || corpo[12] !== 0) throw new Error("Formato de PNG não suportado.");
    } else if (tipo === "IDAT") dados.push(corpo);
    else if (tipo === "IEND") break;
    p += 12 + tamanho;
  }
  const bruto = zlib.inflateSync(Buffer.concat(dados));
  const passo = largura * canais;
  const px = Buffer.alloc(passo * altura);
  for (let y = 0; y < altura; y++) {
    const filtro = bruto[y * (passo + 1)];
    const origem = y * (passo + 1) + 1;
    const destino = y * passo;
    for (let i = 0; i < passo; i++) {
      const a = i >= canais ? px[destino + i - canais] : 0;
      const b = y ? px[destino + i - passo] : 0;
      let previsto = 0;
      if (filtro === 1) previsto = a;
      else if (filtro === 2) previsto = b;
      else if (filtro === 3) previsto = (a + b) >> 1;
      else if (filtro === 4) {
        const c = y && i >= canais ? px[destino + i - passo - canais] : 0;
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        previsto = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[destino + i] = bruto[origem + i] + previsto;
    }
  }
  return { largura, altura, canais, px };
}

function bloco(tipo, corpo) {
  const cabeca = Buffer.alloc(4);
  cabeca.writeUInt32BE(corpo.length);
  const conteudo = Buffer.concat([Buffer.from(tipo, "latin1"), corpo]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(conteudo));
  return Buffer.concat([cabeca, conteudo, crc]);
}

export function codificar({ largura, altura, canais, px }) {
  const passo = largura * canais;
  const linhas = Buffer.alloc((passo + 1) * altura);
  for (let y = 0; y < altura; y++) {
    linhas[y * (passo + 1)] = 1; // filtro "Sub"
    for (let i = 0; i < passo; i++) {
      linhas[y * (passo + 1) + 1 + i] = px[y * passo + i] - (i >= canais ? px[y * passo + i - canais] : 0);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8;
  ihdr[9] = canais === 4 ? 6 : 2;
  return Buffer.concat([ASSINATURA, bloco("IHDR", ihdr), bloco("IDAT", zlib.deflateSync(linhas)), bloco("IEND", Buffer.alloc(0))]);
}

/** Divide cada lado por `fator` (inteiro), usando a média dos pixels, e descarta a transparência. */
export function reduzir(imagem, fator) {
  const { largura, altura, canais, px } = imagem;
  const L = Math.floor(largura / fator), A = Math.floor(altura / fator);
  const saida = Buffer.alloc(L * A * 3);
  const area = fator * fator;
  for (let y = 0; y < A; y++)
    for (let x = 0; x < L; x++)
      for (let c = 0; c < 3; c++) {
        let soma = 0;
        for (let dy = 0; dy < fator; dy++)
          for (let dx = 0; dx < fator; dx++) soma += px[((y * fator + dy) * largura + x * fator + dx) * canais + c];
        saida[(y * L + x) * 3 + c] = Math.round(soma / area);
      }
  return { largura: L, altura: A, canais: 3, px: saida };
}
