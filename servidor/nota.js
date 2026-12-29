// Nota fiscal do consumidor: abre a página oficial que está no QR Code e tira dela só o que é da compra (nunca CPF, caixa ou pagamento)
export const urlNota = u => { try { const x = new URL(String(u).trim().slice(0, 1500).replace(/^http:/i, 'https:')); return x.protocol === 'https:' && !x.port && !x.username && /(^|\.)(sefaz|sef|sefa|sefin|sefp|set|svrs|fazenda|nfce|receita|economia)[\w-]*\..*gov\.br$/.test(x.hostname) && /[?&](p|chNFe)=\d{44}\b/i.test(x.search) ? x.href : null; } catch { return null; } };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const txt = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&([A-Za-z])(acute|grave|circ|tilde|cedil|uml);/g, (m, l, k) => (l + { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', uml: '\u0308' }[k]).normalize('NFC')).replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();
const num = s => { const m = txt(s).match(/\d[\d.]*(?:,\d+)?/); return m ? parseFloat(m[0].replace(/\./g, '').replace(',', '.')) : NaN; };
export function lerPagina(html) {
  const itens = []; for (const [, l] of String(html).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const c = k => (l.match(new RegExp(`<span[^>]*class=["']${k}["'][^>]*>([\\s\\S]*?)</span>`, 'i')) || [])[1], s = txt(c('txtTit2?')), v = num(c('valor')), q = num(txt(c('Rqtd')).replace(/^.*?:/, '')), vu = num(txt(c('RvlUnit')).replace(/^.*?:/, ''));
    if (s && v > 0) itens.push({ s: s.slice(0, 60), q: q > 0 ? q : 1, u: txt(c('RUN')).replace(/^.*?:\s*/, '').toUpperCase().slice(0, 6), vu: vu > 0 ? vu : v, v }); if (itens.length >= 400) break; }
  const T = {}; for (const [, a, b] of String(html).matchAll(/<label[^>]*>([\s\S]*?)<\/label>\s*<span[^>]*>([\s\S]*?)<\/span>/gi)) { const k = txt(a); if (/^Valor total/i.test(k)) T.bruto = num(b); else if (/^Descontos?/i.test(k)) T.desc = num(b); else if (/^Valor a pagar/i.test(k)) T.total = num(b); }
  const soma = Math.round(itens.reduce((a, i) => a + i.v, 0) * 100) / 100, dt = txt(html).match(/Emiss[ãa]o:\s*(\d{2})\/(\d{2})\/(\d{4})/i), loja = txt((String(html).match(/class=["']txtTopo["'][^>]*>([\s\S]*?)<\/div>/i) || [])[1]).slice(0, 40);
  return { loja, d: dt ? `${dt[3]}-${dt[2]}-${dt[1]}` : '', total: T.total || T.bruto || soma, desc: T.desc > 0 ? T.desc : 0, itens };
}
