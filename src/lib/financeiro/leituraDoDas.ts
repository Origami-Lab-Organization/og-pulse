import type { DadosLidosDoDas } from '@/types/impostos';

/**
 * Leitura da guia do DAS (e do extrato do PGDAS-D) por regra, sem IA (ADR-0042). O PDF é da
 * Receita, com rótulos fixos; o que não for achado fica em branco para a pessoa preencher.
 * A guia não traz a receita bruta; o extrato traz ("Receita Bruta do PA").
 */

const MESES: Record<string, string> = {
  janeiro: '01', fevereiro: '02', marco: '03', março: '03', abril: '04', maio: '05', junho: '06',
  julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12',
};

const DINHEIRO = String.raw`(\d{1,3}(?:\.\d{3})*,\d{2})`;

function primeiro(texto: string, padroes: RegExp[]): RegExpMatchArray | null {
  for (const p of padroes) {
    const achado = texto.match(p);
    if (achado) return achado;
  }
  return null;
}

function apuracaoDe(texto: string): string | undefined {
  const porNome = texto.match(/Per[ií]odo\s+de\s+Apura[cç][aã]o[^A-Za-z0-9]*([A-Za-zçÇ]+)\s*\/\s*(\d{4})/i);
  if (porNome && MESES[porNome[1].toLowerCase()]) return `${porNome[2]}-${MESES[porNome[1].toLowerCase()]}`;
  const porNumero = primeiro(texto, [
    /Per[ií]odo\s+de\s+Apura[cç][aã]o[^0-9]*(\d{2})\/(\d{4})/i,
    /PA\s*:?\s*(\d{2})\/(\d{4})/,
  ]);
  return porNumero ? `${porNumero[2]}-${porNumero[1]}` : undefined;
}

function vencimentoDe(texto: string): string | undefined {
  const achado = primeiro(texto, [
    /(?:Data\s+de\s+)?Vencimento[^0-9]*(\d{2})\/(\d{2})\/(\d{4})/i,
    /Pagar\s+(?:este\s+documento\s+)?at[eé][^0-9]*(\d{2})\/(\d{2})\/(\d{4})/i,
  ]);
  return achado ? `${achado[3]}-${achado[2]}-${achado[1]}` : undefined;
}

function valorDe(texto: string): string | undefined {
  const achado = primeiro(texto, [
    new RegExp(String.raw`Valor\s+Total\s+do\s+Documento[^0-9]*${DINHEIRO}`, 'i'),
    new RegExp(String.raw`Total\s+(?:a\s+)?(?:Pagar|Recolher)[^0-9]*${DINHEIRO}`, 'i'),
    new RegExp(String.raw`Valor\s+Total[^0-9]*${DINHEIRO}`, 'i'),
  ]);
  return achado?.[1];
}

function receitaDe(texto: string): string | undefined {
  const achado = texto.match(new RegExp(String.raw`Receita\s+Bruta\s+do\s+PA[^0-9]*${DINHEIRO}`, 'i'));
  return achado?.[1];
}

export function dadosDoTextoDoDas(texto: string): DadosLidosDoDas {
  const t = texto.replace(/\s+/g, ' ');
  return { apuracao: apuracaoDe(t), vencimento: vencimentoDe(t), valor: valorDe(t), receitaBruta: receitaDe(t) };
}

/** Texto de todas as páginas do PDF. O pdfjs só carrega quando alguém envia uma guia. */
export async function textoDoPdf(arquivo: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const documento = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
  const paginas: string[] = [];
  for (let i = 1; i <= documento.numPages; i++) {
    const conteudo = await (await documento.getPage(i)).getTextContent();
    paginas.push(conteudo.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return paginas.join(' ');
}

export async function lerDas(arquivo: File): Promise<DadosLidosDoDas> {
  return dadosDoTextoDoDas(await textoDoPdf(arquivo));
}
