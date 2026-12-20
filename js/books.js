// Libros: abrir EPUB y TXT propios y buscar libros libres (Proyecto Gutenberg vía Gutendex, sin claves)

// Lee un ZIP (los EPUB son ZIP) sin librerías: índice central + descompresión del propio navegador
export async function unzip(buf) {
  const dv = new DataView(buf); let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo no es un EPUB válido');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder(), files = {};
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    files[dec.decode(new Uint8Array(buf, p + 46, nl))] = { method, csize, off };
    p += 46 + nl + el + cl;
  }
  return {
    names: Object.keys(files),
    async text(name) {
      const f = files[name]; if (!f) return null;
      const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
      const data = new Uint8Array(buf, start, f.csize);
      if (f.method === 0) return dec.decode(data);
      const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(s).text();
    },
  };
}

const attr = (tag, name) => (tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i')) || tag.match(new RegExp(`${name}\\s*=\\s*'([^']*)'`, 'i')) || [])[1];
const unesc = s => (s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
function joinPath(dir, href) {
  const parts = (dir ? dir + '/' + href : href).split('#')[0].split('/'), out = [];
  for (const x of parts) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
  return decodeURIComponent(out.join('/'));
}

// Devuelve título, autor y capítulos (XHTML sin limpiar; la app los limpia antes de mostrarlos)
export async function parseEpub(buf) {
  const z = await unzip(buf);
  const container = await z.text('META-INF/container.xml');
  const opfPath = container && attr(container.match(/<rootfile\b[^>]*>/i)?.[0] || '', 'full-path');
  if (!opfPath) throw new Error('El EPUB no tiene índice');
  const opf = await z.text(opfPath); const dir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const title = unesc(opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i)?.[1]) || 'Libro sin título';
  const author = unesc(opf.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i)?.[1]);
  const manifest = {};
  for (const tag of opf.match(/<item\b[^>]*>/gi) || []) manifest[attr(tag, 'id')] = { href: attr(tag, 'href'), type: attr(tag, 'media-type') };
  const chapters = [];
  for (const tag of opf.match(/<itemref\b[^>]*>/gi) || []) {
    const it = manifest[attr(tag, 'idref')]; if (!it || !/html/.test(it.type || 'html')) continue;
    const x = await z.text(joinPath(dir, it.href)); if (!x) continue;
    const body = x.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || x;
    const ct = unesc((x.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i)?.[1] || x.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/<[^>]+>/g, ''));
    if (body.replace(/<[^>]+>/g, '').trim().length < 2) continue;
    chapters.push({ title: ct || `Capítulo ${chapters.length + 1}`, html: body });
  }
  if (!chapters.length) throw new Error('No he encontrado texto en este EPUB');
  return { title, author, chapters };
}

// Texto plano: se parte en capítulos por los títulos típicos o en trozos de unas 4.000 palabras
export function parseTxt(text, name = 'Libro') {
  const clean = text.replace(/\r\n?/g, '\n');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const parts = clean.split(/\n(?=(?:CAP[IÍ]TULO|Cap[ií]tulo|CHAPTER|Chapter|PARTE|Parte)\s+[\wIVXLC]+)/);
  const blocks = parts.length > 1 ? parts : (() => { const w = clean.split(/(\n\s*\n)/); const out = []; let cur = '', words = 0; for (const s of w) { cur += s; words += s.split(/\s+/).length; if (words > 4000) { out.push(cur); cur = ''; words = 0; } } if (cur.trim()) out.push(cur); return out; })();
  const HEAD = /^(?:CAP[IÍ]TULO|Cap[ií]tulo|CHAPTER|Chapter|PARTE|Parte)\s+[\wIVXLC]+/;
  const chapters = blocks.filter(b => b.trim()).map((b, i) => {
    const lines = b.trim().split('\n'); const head = parts.length > 1 && HEAD.test(lines[0]);
    const body = head ? lines.slice(1).join('\n') : b.trim();
    return {
      title: head ? lines[0].slice(0, 80) : parts.length > 1 && i === 0 ? 'Inicio' : `Parte ${i + 1}`,
      html: body.trim().split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, ' ')}</p>`).join(''),
    };
  });
  return { title: name.replace(/\.[^.]+$/, ''), author: '', chapters };
}

// Libros libres de derechos del Proyecto Gutenberg
export async function searchFreeBooks(q, fetchFn = fetch, lang = 'es') {
  const url = `https://gutendex.com/books/?search=${encodeURIComponent(q)}${lang ? '&languages=' + lang : ''}`;
  const r = await fetchFn(url); if (!r.ok) throw new Error('No se pudo buscar libros ahora');
  const j = await r.json();
  return (j.results || []).map(b => {
    const f = b.formats || {};
    const epub = f['application/epub+zip'];
    const txt = Object.entries(f).find(([k]) => k.startsWith('text/plain'))?.[1];
    return { id: 'gut:' + b.id, title: b.title, author: (b.authors || []).map(a => a.name.split(', ').reverse().join(' ')).join(', '), cover: f['image/jpeg'] || '', epub, txt };
  }).filter(b => b.epub || b.txt);
}
