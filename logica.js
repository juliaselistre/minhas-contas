// Regras do app: leitura de arquivos, categorias, duplicados, parcelas e previsão.
// Convenção: v < 0 sai dinheiro (ou compra no cartão), v > 0 entra (ou estorno).
(function (root) {
  const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const r2 = x => Math.round(x * 100) / 100;
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const slug = s => norm(s).toLowerCase() || 'banco';
  const pad = n => String(n).padStart(2, '0');
  const mesAdd = (m, k) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + k; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };
  const mesDif = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const mesNome = (m, ano = true) => MESES[+m.slice(5, 7) - 1] + (ano ? ' ' + m.slice(0, 4) : '');
  const dias = (a, b) => Math.abs(Date.UTC(+a.slice(0, 4), a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), b.slice(5, 7) - 1, +b.slice(8, 10))) / 864e5;
  const valor = s => {
    s = String(s).replace(/[R$\s\u00a0]/g, ''); const neg = /^-|-$|^\(/.test(s); s = s.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/\.\d{1,2}$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(/[.,]/g, '');
    const n = parseFloat(s); return isNaN(n) ? NaN : r2(neg ? -n : n);
  };
  const hash = s => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { h = (h * 33) ^ s.charCodeAt(i); g = (g * 31) ^ s.charCodeAt(i); } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };

  // ---------- categorias ----------
  const CATS = ['Moradia','Mercado','Restaurantes e delivery','Assinaturas e apps','Saúde e farmácia','Beleza e roupas','Compras e casa','Transporte','Lazer','Educação','Celular e internet','Seguros e taxas','Cartões sem detalhe','Pix para pessoas','Outros','Salário','Pix recebidos','Contas próprias','Investimentos','Transferência interna'];
  const NEUTRAS = ['Investimentos', 'Transferência interna'];
  const FIXAS = ['Moradia', 'Assinaturas e apps', 'Educação', 'Celular e internet', 'Seguros e taxas', 'Salário', 'Contas próprias', 'Cartões sem detalhe'];
  // [padrão, categoria, nome curto]
  const REGRAS = [
    [/^IOF/i, 'Seguros e taxas', 'IOF'], [/CINEMARK/i, 'Lazer', 'Cinemark'], [/OPENAI|CHATGPT/i, 'Assinaturas e apps', 'ChatGPT'], [/UBER/i, 'Transporte', 'Uber'],
    [/99FOOD|Z[ÉE] DELIVERY|CACAU SHOW|SORVET|DOCERIA|EMPADA|CAMPEIRO|BEER|\bJAH\b/i, 'Restaurantes e delivery'], [/^Loja \d{4}$|LEROY/i, 'Compras e casa'],
    [/AMAZON PRIME ALUGUEL/i, 'Lazer', 'Prime Video aluguel'], [/GRPQA|QUINTO ?ANDAR/i, 'Moradia', 'QuintoAndar'], [/GARANTE/i, 'Moradia', 'Garante'], [/CONDOMIN|ALUGUEL|CEEE|EQUATORIAL|DMAE/i, 'Moradia'],
    [/PEFISA/i, 'Cartões sem detalhe', 'Pefisa'],
    [/IFD\*IFOOD CLUB/i, 'Assinaturas e apps', 'Clube iFood'], [/^IFD\*|IFOOD/i, 'Restaurantes e delivery'],
    [/SPOTIFY/i, 'Assinaturas e apps', 'Spotify'], [/YOUTUBE/i, 'Assinaturas e apps', 'YouTube'], [/CAPCUT/i, 'Assinaturas e apps', 'CapCut'], [/AUDIBLE/i, 'Assinaturas e apps', 'Audible'],
    [/G1SK|GOOGLE ?\*?ONE|GOOGLE GOOGLE/i, 'Assinaturas e apps', 'Google One'], [/MY FINANCES/i, 'Assinaturas e apps', 'My Finances'], [/CLAUDE|ANTHROPIC/i, 'Assinaturas e apps', 'Claude'],
    [/AMAZON PRIME CANAIS/i, 'Assinaturas e apps', 'Prime Video Canais'], [/MELIMAIS/i, 'Assinaturas e apps', 'Meli+'], [/NIMTECH/i, 'Assinaturas e apps', 'Nimtech'],
    [/NETFLIX/i, 'Assinaturas e apps', 'Netflix'], [/CANVA/i, 'Assinaturas e apps', 'Canva'], [/AMAZON AD FREE/i, 'Assinaturas e apps', 'Prime Video sem anúncios'], [/SERIESGUIDE/i, 'Assinaturas e apps', 'SeriesGuide'], [/GOOGLE PLAY P/i, 'Assinaturas e apps', 'Google Play'], [/DISNEY|HBO|GLOBOPLAY|APPLE\.COM|OPENAI|CHATGPT|CANVA/i, 'Assinaturas e apps'], [/WELLHUB|GYMPASS/i, 'Assinaturas e apps', 'Wellhub'],
    [/PANVEL|FARMA|DROGA|CLINIC|LABORAT|HOSPITAL|ODONTO/i, 'Saúde e farmácia'],
    [/BELSHOP|BELEZA NA WEB|BOTICARIO|RENNER|CEA MODAS|C&A|CALCADOS|RIACHUELO|\bZARA\b|SEPHORA/i, 'Beleza e roupas'],
    [/CARREFOUR|GECEPEL|CESTTO|QUITANDINHA|BOURBON|ZAFFARI|SUPERMERC|ATACAD|PADARIA|ASUN/i, 'Mercado'],
    [/ESTAC|ESTACIONA|UBER|99APP|99POP|POSTO|SHELL|IPIRANGA P|PEDAGIO|SEM PARAR/i, 'Transporte'],
    [/CINEMARK|STEAM|PARQUE|INGRESSO|SYMPLA|PATRIMONIO DO 4/i, 'Lazer'],
    [/ESPETARIA|COCINA|RESTAUR|BURRITO|TEMAKI|CAFE|JERONIMO|BRICK|BEB$|PLANETADASBEB|LANCHE|PIZZA|SUSHI|DELIVERY|GEADA FRIA|BURGER/i, 'Restaurantes e delivery'],
    [/HASHTAG TREI|KIWIFY|HOTMART|UDEMY|ALURA/i, 'Educação'],
    [/CLARO|VIVO|TIM S|OI FIBRA/i, 'Celular e internet'],
    [/^IOF|ENCARGO|SEGURO|ANUIDADE|TARIFA|JUROS|MULTA/i, 'Seguros e taxas'],
    [/AMAZON|SHOPEE|MADEIRA|BRASTEMP|MERCADOLIVRE|TEMU|AMERICANAS|CENTER SHOP|MAGALU|ALIEXPRESS|SUPERLEGAL|MOBIS/i, 'Compras e casa'],
  ];
  // nome de loja legível: tira prefixo de maquininha, números soltos e caixa alta
  const limpo = s => { let x = String(s).replace(/^(dl|mp|paygo|99food|z[ée] delivery)\s?\*\s?/i, '').replace(/^(MP|IFD|HTM|DL|EFI|ZP|HNA|PAG|WL|IFOOD)\s?\*?\s?(?=\S{3})/, '').replace(/^\d{5,}\s?(?=[A-Za-z])/, '').replace(/^(\w+)\s?\*\s?\1\w*$/i, '$1').replace(/^\*|\s\d{5,}$/g, '').replace(/\s?\*\s?/g, ' ').trim() || String(s); if (/^STEAM/i.test(x)) x = 'Steam'; return (x = /[a-z]/.test(x) ? (/\s/.test(x) ? x : x.replace(/([a-z])([A-Z])/g, '$1 $2')) : titulo(x))[0].toUpperCase() + x.slice(1); };
  const regra = s => REGRAS.find(r => r[0].test(s));
  const nomeCurto = s => { const r = regra(s); return (r && r[2]) || s; };
  const nomeBom = s => { const n = nomeCurto(s); return n === s ? limpo(s) : n; };
  const chave = t => norm(nomeCurto(t.s)).slice(0, 24);
  function categoria(t, regras) {
    if (t.c) return t.c;
    const u = regras && regras[chave(t)]; if (u) return u;
    if (/^Resgate|^Aplica|RDB|CDB/i.test(t.s)) return 'Investimentos';
    if (t.o) return 'Contas próprias';
    if (t.f && !regra(t.s)) return 'Cartões sem detalhe';
    const r = regra(t.s); if (r) return r[1];
    if (/pix|transfer/i.test(t.t || '')) return t.v > 0 ? 'Pix recebidos' : 'Pix para pessoas';
    return 'Outros';
  }

  // ---------- leitura ----------
  // páginas = [[{x,y,w,s}]], y de cima para baixo
  const linhas = its => { const L = []; its.slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach(i => { const l = L.find(l => Math.abs(l.y - i.y) <= 1.6); l ? l.i.push(i) : L.push({ y: i.y, i: [i] }); }); L.forEach(l => l.i.sort((a, b) => a.x - b.x)); return L; };
  const parcela = s => { const m = s.match(/^(.*?)[\s-]*(?:Parcela\s*)?(\d{2}|\d{1,2}(?=\/\d))\s*\/\s*(\d{1,2})$/i); if (!m) return { s }; const p = +m[2], n = +m[3]; return n > 1 && p >= 1 && p <= n ? { s: m[1].trim(), p, n } : { s }; };
  const anoDe = (dm, ref) => { const [d, m] = dm.split('/'); const y = +ref.slice(0, 4) - (+m > +ref.slice(5, 7) ? 1 : 0); return `${y}-${m}-${d}`; };
  const brData = s => { const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m && `${m[3]}-${m[2]}-${m[1]}`; };

  function lerBradesco(pgs) {
    const txt = pgs.map(p => linhas(p).map(l => l.i.map(i => i.s).join(' ')).join('\n')).join('\n');
    if (!/Bradesco/i.test(txt) || !/Hist[óo]rico de Lan[çc]amentos/i.test(txt)) return null;
    const venc = brData((txt.match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0]);
    const g = re => { const m = txt.match(re); return m ? valor(m[1]) : null; };
    const out = { banco: 'Bradesco', tipo: 'cartao', conta: (txt.match(/XXXX (\d{4})/) || [])[1] || '', venc, mes: venc.slice(0, 7), aberta: false, txs: [],
      total: g(/Total da fatura em real\s+([\d.,]+)/), limite: g(/Compras R\$ ([\d.,]+)/), usado: g(/Compras R\$ [\d.,]+ R\$ ([\d.,]+)/), futuras: g(/Total para as pr[óo]ximas faturas R\$ ([\d.,]+)/) };
    const pf = txt.match(/pr[óo]xima fatura [ée] dia (\d{2}\/\d{2}\/\d{4})/); if (pf) out.prox = brData(pf[1]);
    const proc = txt.match(/Data do Documento[\s\S]*?(\d{2}\/\d{2}\/\d{4})/); out.fecha = proc ? brData(proc[1]) : mesAdd(out.mes, -1) + '-28';
    pgs.forEach((p, k) => { if (!k) return;
      linhas(p.filter(i => i.x < 356)).forEach(l => {
        const a = l.i[0]; if (!/^\d{2}\/\d{2}$/.test(a.s.trim())) return;
        const num = l.i.filter(i => i.x > 300).map(i => i.s).join(' '); const v = valor(num); if (isNaN(v)) return;
        const d = l.i.filter(i => i !== a && i.x < 200).map(i => i.s.trim()).join(' ').replace(/\s+/g, ' ').replace(/ \d[\d.]*,\d{2}( .*)?$/, '');
        if (/^PAG BOLETO|^PAGAMENTO/i.test(d)) { out.pago = r2((out.pago || 0) + Math.abs(v)); return; }
        out.txs.push({ d: anoDe(a.s.trim(), out.fecha), ...parcela(d), v: -v });
      });
    });
    return [out];
  }

  const titulo = s => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(D[aeo]s?)\s/g, m => m.toLowerCase()) : s;
  function lerNubankConta(pgs) {
    const todo = pgs.map(p => p.map(i => i.s).join(' ')).join(' ');
    if (!/nubank/i.test(todo) || !/Movimenta[çc][õo]es/i.test(todo)) return null;
    const topo = pgs[0].filter(i => i.y < 110 && i.x > 350).sort((a, b) => a.y - b.y)[0]; const dono = norm(topo && topo.s);
    const out = { banco: 'Nubank', tipo: 'conta', conta: '', txs: [] }; let dia = null, sinal = 0, cur = null;
    const M3 = MESES.map(m => m.toUpperCase());
    pgs.forEach((p, k) => {
      const L = linhas(p); let ativo = k > 0;
      for (const l of L) {
        const t = l.i.map(i => i.s).join(' ').trim();
        if (/^Tem alguma d|^O saldo l[íi]quido/i.test(t)) { if (/^O saldo/.test(t)) return; break; }
        if (!k && l.i.some(i => i.x > 300 && /^Saldo final do per/.test(i.s))) out.saldo = valor(l.i[l.i.length - 1].s);
        if (!k && /^Movimenta/.test(t)) { ativo = true; continue; }
        const per = t.match(/^(\d{2}) DE ([A-ZÇ]+) DE (\d{4}) a (\d{2}) DE ([A-ZÇ]+) DE (\d{4})/i);
        if (per) { out.saldoEm = `${per[6]}-${pad(M3.indexOf(per[5].slice(0, 3)) + 1)}-${per[4]}`; continue; }
        if (!ativo || l.y < 115) continue;
        const h = t.match(/^(\d{2}) ([A-Z]{3}) (\d{4})/); if (h) dia = `${h[3]}-${pad(M3.indexOf(h[2]) + 1)}-${h[1]}`;
        const s = t.match(/Total de (entradas|sa[íi]das)/i); if (s) { sinal = s[1][0] === 'e' ? 1 : -1; cur = null; continue; }
        if (h) continue;
        const a = l.i.filter(i => i.x >= 110 && i.x < 255).map(i => i.s).join(' '), b = l.i.filter(i => i.x >= 255 && i.x < 470).map(i => i.s).join(' '), n = l.i.filter(i => i.x >= 470).map(i => i.s).join(' ');
        if (/^\d[\d.]*,\d{2}$/.test(n.trim())) { cur = { d: dia, a, b, v: r2(sinal * valor(n)) }; out.txs.push(cur); }
        else if (cur) { if (a) cur.a += ' ' + a; if (b) cur.b += ' ' + b; }
      }
    });
    out.txs = out.txs.map(x => {
      const t = { d: x.d, v: x.v }; let nome = x.b.split(/\s+-\s+/)[0].replace(/\(Transfer.*$/, '').trim().replace(/^\d{2}\.\d{3}\.\d{3}\s+(?=\D)/, ''); const ap = nome.match(/^(.+?)\s*\((.{3,})$/); if (ap) { const q = ap[2].replace(/\)$/, '').trim(); nome = q.replace(/^\d{2}\.\d{3}\.\d{3}\s+/, ''); if (norm(q) !== norm(ap[1])) t.x = ap[1].split('|')[0].trim(); }
      t.t = /Pix/i.test(x.a) ? (x.v > 0 ? 'Pix recebido' : 'Pix enviado') : /Transfer/i.test(x.a) ? (x.v > 0 ? 'Pix recebido' : 'Pix enviado') : /boleto/i.test(x.a) ? 'Boleto' : /d[ée]bito/i.test(x.a) ? 'Débito' : /fatura/i.test(x.a) ? 'Fatura' : '';
      t.s = nome ? titulo(nome) : x.a.trim();
      if (/^Pagamento de fatura/i.test(x.a)) { t.s = 'Fatura do cartão Nubank'; t.f = 'Nubank'; }
      if (/boleto/i.test(x.a) && /^BANCO |PEFISA/i.test(nome)) { t.f = titulo(nome.replace(/^BANCO | S\.?A.*$/gi, '')); if (/^BANCO /i.test(nome)) t.s = 'Fatura do cartão ' + t.f; }
      if (/FATURA PEFISA/i.test(nome)) { t.f = 'Pefisa'; t.s = 'Pefisa'; }
      if (dono && norm(nome) === dono) { const bk = (x.b.match(/SANTANDER|99PAY|\bXP\b|CAIXA|ITA[ÚU]|BRADESCO|INTER|C6|PICPAY|MERCADO PAGO|BRASIL|NU PAG/i) || ['outro banco'])[0]; t.o = bk === '99PAY' ? '99Pay' : bk === 'XP' ? 'XP' : titulo(bk.toUpperCase()); t.s = (x.v > 0 ? 'Da minha conta ' : 'Para minha conta ') + t.o; }
      return t;
    });
    return [out];
  }

  // cartão Nubank em PDF: "02 OUT  •••• 8568  Loja - Parcela 5/6  R$ 33,33"
  function lerNubankCartao(pgs) {
    const todo = pgs.map(p => p.map(i => i.s).join(' ')).join(' '); if (!/TRANSA[ÇC][ÕO]ES/.test(todo) || !/RESUMO DA FATURA ATUAL/i.test(todo) || !/nubank|Nu Pagamentos/i.test(todo)) return null;
    const M3 = MESES.map(m => m.toUpperCase()), dt = t => { const m = String(t || '').match(/(\d{2}) ([A-Z]{3}) (\d{4})/); return m && `${m[3]}-${pad(M3.indexOf(m[2]) + 1)}-${m[1]}`; };
    const linhasT = pgs.flatMap(p => linhas(p).map(l => l.i.map(i => i.s).join(' '))), acha = re => { const l = linhasT.find(x => re.test(x)); return l && valor((l.match(/[−-]?\s?R\$\s?([\d.,]+)\s*$/) || [])[1] || ''); };
    const venc = dt((todo.match(/vencimento:\s*(\d{2} [A-Z]{3} \d{4})/i) || [])[1]); if (!venc) return null; const fecha = dt((todo.match(/ENVIO (\d{2} [A-Z]{3} \d{4})/) || [])[1]) || venc;
    const lim = linhasT.find(x => /^Limite total R\$/.test(x)), lv = lim ? lim.match(/R\$\s?[\d.,]+/g).map(valor) : [];
    const out = { banco: 'Nubank', tipo: 'cartao', conta: '', venc, mes: venc.slice(0, 7), fecha, aberta: false, total: acha(/^Total a pagar R\$\s?[\d.,]+$/), prox: dt((todo.match(/Fechamento da pr[óo]xima fatura\s+(\d{2} [A-Z]{3} \d{4})/) || [])[1]), futuras: acha(/^Saldo em aberto total/), txs: [] };
    const lt = todo.match(/Limite total do cart[ãa]o de cr[ée]dito:\s*(R\$\s?[\d.,]+)/); if (lt) out.limite = valor(lt[1]); if (lv.length) out.usado = lv[0];
    const k = pgs.findIndex(p => p.some(i => /^TRANSA[ÇC][ÕO]ES$/.test(i.s.trim())));
    pgs.slice(k).forEach(p => linhas(p).forEach(l => { const d = l.i[0].s.trim().match(/^(\d{2}) ([A-Z]{3})$/); if (!d || l.i[0].x > 160) return; const ult = l.i[l.i.length - 1].s; if (!/R\$/.test(ult)) return; const v = valor(ult.replace(/−/g, '-')); if (isNaN(v)) return;
      const ds = l.i.slice(1, -1).map(i => i.s.trim()).filter(x => !/^•+\s*\d{4}$/.test(x)).join(' ').replace(/^•+\s*\d{4}\s*/, '').replace(/["“”]/g, '').trim(); if (/^Pagamento em /i.test(ds)) { out.pago = r2((out.pago || 0) + Math.abs(v)); return; }
      const m = pad(M3.indexOf(d[2]) + 1), y = +fecha.slice(0, 4) - (m > fecha.slice(5, 7) ? 1 : 0), pc = parcela(ds); if (pc.n) pc.s = pc.s.replace(/[\s-]*Parcela$/i, ''); out.txs.push({ d: `${y}-${m}-${d[1]}`, ...pc, v: -v }); }));
    return out.txs.length ? [out] : null;
  }
  // Pefisa / Pernambucanas: "17/05/2026 7063 PARC.6/10 ... 306,50-" (menos = débito, mais = crédito)
  function lerPefisa(pgs) {
    const todo = pgs.map(p => p.map(i => i.s).join(' ')).join(' '); if (!/PERNAMBUCANAS|PEFISA/i.test(todo) || !/DEMONSTRATIVO/.test(todo)) return null; const p = pgs.find(p => p.some(i => i.s.trim() === 'DEMONSTRATIVO')), L = linhas(p);
    const cab = p.find(i => i.s.trim() === 'VENCIMENTO'), perto = (re, a) => { const c = p.filter(i => re.test(i.s) && i.y > a.y && i.y - a.y < 20).sort((x, y) => Math.abs(x.x + x.w / 2 - a.x - a.w / 2) - Math.abs(y.x + y.w / 2 - a.x - a.w / 2))[0]; return c && c.s; };
    const venc = brData(perto(/\d{2}\/\d{2}\/\d{4}/, cab) || ''), tc = p.find(i => /^VALOR TOTAL/.test(i.s.trim())); if (!venc || !tc) return null;
    const out = { banco: 'Pefisa', tipo: 'cartao', conta: (todo.match(/6505\S*?(\d{4})\b/) || todo.match(/\*{4}\.(\d{4})\b/) || [])[1] || '', venc, mes: venc.slice(0, 7), aberta: false, total: valor(perto(/R\$/, tc)), anterior: 0, pago: 0, txs: [] };
    const lm = L.map(l => l.i.map(i => i.s).join(' ')).find(x => /^Limite Rotativo/.test(x)); if (lm) out.limite = valor((lm.match(/R\$\s?[\d.,]+/) || [''])[0]);
    const sinal = x => { const m = x.trim().match(/^([\d.]+,\d{2})([+-])$/); return m && r2(valor(m[1]) * (m[2] === '-' ? -1 : 1)); };
    linhas(p.filter(i => i.x > 298)).forEach(l => { const v = sinal(l.i[l.i.length - 1].s); if (v == null) return; const a = l.i[0].s.trim(); if (/^Total da Fatura Anterior/i.test(a)) { out.anterior = -v; return; }
      const d = brData(a); if (!d) return; let ds = l.i.slice(1, -1).filter(i => i.x < 445).map(i => i.s.trim()).join(' '); if (!ds) { const viz = p.find(i => i.x > 330 && i.x < 345 && Math.abs(i.y - l.y) < 3); ds = viz ? viz.s.trim() : ''; } if (/^PAGAMENTO/i.test(ds)) { out.pago = r2(out.pago + v); return; }
      const m = ds.match(/^(.*?)\s*PARC\.\s*(\d+)\/(\d+)$/i), t = { d, s: m ? m[1] : ds, v }; if (/^\d{4}$/.test(t.s)) t.s = 'Loja ' + t.s; if (m && !/ANUIDADE/i.test(ds)) { t.p = +m[2]; t.n = +m[3]; } out.txs.push(t); });
    return out.txs.length ? [out] : null;
  }

  const separa = (l, sep) => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; } else if (ch === sep && !q) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; };
  const isoData = s => { s = String(s).trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}` : null; };
  function lerCSV(txt, nome) {
    const L = txt.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()); let hi = -1, H, sep;
    for (let i = 0; i < Math.min(L.length, 25) && hi < 0; i++) for (const s of [';', ',', '\t']) { const c = separa(L[i], s).map(norm); if (c.length > 1 && c.some(x => /^(DATA|DATE|DT)/.test(x)) && c.some(x => /VALOR|AMOUNT|CREDITO|DEBITO/.test(x))) { hi = i; H = c; sep = s; break; } }
    if (hi < 0) return null;
    const col = re => H.findIndex(x => re.test(x));
    const cd = col(/^(DATA|DATE|DT)/), cv = col(/^VALOR|AMOUNT/), cs = [/^(TITLE|DESCRICAO|DESCRIPTION|HISTORICO|ESTABELECIMENTO|LANCAMENTO)/, /^(NOME|DETALHE|MEMO|TITULO)/].map(col).find(i => i >= 0), cr = col(/^CREDITO/), db = col(/^DEBITO/), cp = col(/^PARCELA/), cc = col(/^CATEGORIA/);
    const nu = /nubank/i.test(nome) || H.includes('IDENTIFICADOR') || (H.includes('TITLE') && H.includes('AMOUNT'));
    const cart = H.includes('TITLE') || /fatura|cart/i.test(nome);
    const txs = L.slice(hi + 1).map(l => separa(l, sep)).map(c => {
      const d = isoData(c[cd]); let v = cv >= 0 ? valor(c[cv]) : NaN; if (cv < 0) { const a = valor(c[cr] || '0') || 0, b = valor(c[db] || '0') || 0; v = r2(Math.abs(a) - Math.abs(b)); }
      if (!d || isNaN(v) || !v) return null; let bruto = (c[cs] || 'Sem descrição').replace(/•+\.\d+\.\d+-•+/g, '').trim();
      const t = { d, v }; let m = bruto.match(/^(Transfer[êe]ncia [^-]*?)\s-\s([^-]+)/i); if (m) { t.t = v > 0 ? 'Pix recebido' : 'Pix enviado'; bruto = titulo(m[2].trim()); }
      else if ((m = bruto.match(/^Pagamento de boleto efetuado\s-\s(.+)/i))) { t.t = 'Boleto'; bruto = titulo(m[1].trim()); const bk = bruto.match(/^Banco (\S+)/i); if (bk || /pefisa/i.test(bruto)) { t.f = bk ? titulo(bk[1].toUpperCase()) : 'Pefisa'; if (bk) bruto = 'Fatura do cartão ' + t.f; } }
      else if (/^Pagamento de fatura/i.test(bruto)) { t.t = 'Fatura'; t.f = 'Nubank'; bruto = 'Fatura do cartão Nubank'; }
      Object.assign(t, parcela(bruto)); if (cp >= 0) { const q = (c[cp] || '').match(/(\d+)\D+(\d+)/); if (q && +q[2] > 1) { t.p = +q[1]; t.n = +q[2]; } }
      if (cc >= 0) { const k = CATS.find(x => norm(x) === norm(c[cc])); if (k) t.c = k; } return t;
    }).filter(Boolean);
    if (!txs.length) return null;
    const nomeD = (nome.match(/(\d{4})-(\d{2})-(\d{2})/) || [])[0];
    return [{ banco: nu ? 'Nubank' : '', tipo: cart ? 'cartao' : 'conta', conta: '', txs, mes: cart && nomeD ? nomeD.slice(0, 7) : null, venc: cart && nomeD ? nomeD : null, bruto: true }];
  }
  function lerOFX(txt, nome, hoje) {
    if (!/<OFX>|OFXHEADER/i.test(txt)) return null; const tag = (b, t) => ((b.match(new RegExp('<' + t + '>([^<\\r\\n]*)', 'i')) || [])[1] || '').trim(); const dt = s => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    const org = tag(txt, 'ORG') + ' ' + tag(txt, 'FID') + ' ' + tag(txt, 'BANKID'); const BK = [[/NU PAG|NUBANK|0?260/i, 'Nubank'], [/BRADESCO|0?237/i, 'Bradesco'], [/SANTANDER|0?033/i, 'Santander'], [/CAIXA|0?104/i, 'Caixa'], [/ITA|0?341/i, 'Itaú'], [/INTER|0?077/i, 'Inter'], [/BRASIL|0?001/i, 'Banco do Brasil']];
    const txs = txt.split(/<STMTTRN>/i).slice(1).map(b => ({ d: dt(tag(b, 'DTPOSTED')), v: r2(parseFloat(tag(b, 'TRNAMT').replace(',', '.'))), ...parcela((tag(b, 'MEMO') || tag(b, 'NAME')).slice(0, 80)) })).filter(t => t.v && /^\d{4}-\d{2}-\d{2}$/.test(t.d));
    if (!txs.length) return null; const cart = /<CREDITCARDMSGSRS|<CCSTMTRS/i.test(txt); const lb = txt.split(/<LEDGERBAL>/i)[1];
    if (cart) { const nd = (String(nome || '').match(/(\d{4}-\d{2}-\d{2})/) || [])[1], fim = dt(tag(txt, 'DTEND')); const bk = (BK.find(b => b[0].test(org)) || [])[1] || ''; txs.forEach(t => { t.s = t.s.replace(/["“”]/g, ''); });
      return [{ banco: bk, tipo: 'cartao', conta: '', aberta: !!hoje && fim > hoje, venc: nd || null, mes: nd ? nd.slice(0, 7) : null, total: lb ? Math.abs(valor(tag(lb, 'BALAMT'))) : null, txs: txs.filter(t => !(t.v > 0 && /^Pagamento/i.test(t.s))) }]; }
    return [{ banco: (BK.find(b => b[0].test(org)) || [])[1] || '', tipo: cart ? 'cartao' : 'conta', conta: '', txs, saldo: lb && !cart ? valor(tag(lb, 'BALAMT')) : null, saldoEm: lb && !cart ? dt(tag(lb, 'DTASOF')) : null, mes: null }];
  }
  function deIA(j, hoje) {
    const g = Array.isArray(j) ? { lancamentos: j } : j || {}; const cart = !/conta/i.test(g.tipo || 'cartao');
    const ref = isoData(g.venc || '') || hoje;
    const txs = (g.lancamentos || []).map(x => { const s = String(x.data || ''), dm = s.match(/^(\d{2})\/(\d{2})$/); const d = dm ? anoDe(s, ref) : isoData(s); let v = typeof x.valor === 'number' ? x.valor : valor(x.valor); if (!d || isNaN(v) || !v) return null;
      const ds = String(x.descricao || 'Sem descrição').slice(0, 80); if (/SALDO ANTERIOR|^PAG BOLETO|^PAGAMENTO (RECEBIDO|EFETUADO|DE FATURA)/i.test(ds) && cart) return null;
      const t = { d, v: r2(cart ? -v : v), ...parcela(ds) }; const q = String(x.parcela || '').match(/(\d+)\s*\/\s*(\d+)/); if (q && +q[2] > 1) { t.p = +q[1]; t.n = +q[2]; } if (!cart && /pix|transf/i.test(ds)) t.t = v > 0 ? 'Pix recebido' : 'Pix enviado'; return t; }).filter(Boolean);
    return txs.length ? [{ banco: String(g.banco || '').slice(0, 30), tipo: cart ? 'cartao' : 'conta', conta: (String(g.final || '').match(/\d{4}$/) || [''])[0], aberta: !!g.aberta, venc: isoData(g.venc || ''), mes: isoData(g.venc || '') ? isoData(g.venc).slice(0, 7) : null, total: g.total == null ? null : Math.abs(typeof g.total === 'number' ? g.total : valor(g.total)), txs }] : null;
  }

  // ---------- subcategorias: [nome, padrão no texto do extrato] ----------
  const SUBS = {
    'Moradia': [['Manutenção', /INOVAFER|MANUTEN|CHAVEIRO|ELETRIC|ENCANAD/i], ['Contas da casa', /CEEE|EQUATORIAL|DMAE|CORSAN|\bLUZ\b|\bGAS\b/i], ['Condomínio', /GARANTE|COND\b|CONDOM/i], ['Aluguel', /GRPQA|QUINTO|ALUGUEL/i]],
    'Mercado': [['Padaria', /PADARIA|CONFEIT/i], ['Mercadinho', /QUITANDINHA|MINIMERC/i], ['Supermercado', /CESTTO|GECEPEL|BOURBON|CARREFOUR|ZAFFARI|ASUN|SUPERMERC|ATACAD/i]],
    'Restaurantes e delivery': [['Delivery', /IFD|IFOOD|99 ?FOOD|DELIVERY/i], ['Cafés e doces', /CAFE|CACAU|CHOCOLAT|SORVET|DOCERIA|CREMOLATTO|EMPADA/i], ['Rolês', /\bZIG\b|BEER|BRITABAR|BREWPUB|\bBAR\b|GUAVA|CAMPEIRO|BEBS?$/i], ['Restaurantes', /RESTAUR|BURRITO|TEMAKI|COCINA|ESPETARIA|JERONIMO|SUSHI|PIZZA|GALETO|OCEANICA|BRICK|BURGER/i]],
    'Assinaturas e apps': [['Streaming e música', /SPOTIFY|YOUTUBE|NETFLIX|PRIME|AMAZON AD|DISNEY|HBO|GLOBOPLAY|AUDIBLE|SERIESGUIDE/i], ['Trabalho e IA', /OPENAI|CHATGPT|CLAUDE|ANTHROPIC|CAPCUT|CANVA/i], ['Nuvem', /GOOGLE ?\*?ONE|G1SK|GOOGLE GOOGLE|ICLOUD/i], ['Academia', /WELLHUB|GYMPASS/i], ['Finanças', /NIMTECH|MY FINANCES/i], ['Clubes', /MELIMAIS|IFOOD CLUB/i]],
    'Saúde e farmácia': [['Remédios', /PANVEL|FARMA|DROGA|DIMED/i], ['Exames', /LABORAT|EXAME/i], ['Consultas', /CLINIC|PSICO|HOSPITAL|ODONTO/i], ['Academia', null]],
    'Beleza e roupas': [['Roupas e calçados', /RENNER|CEA MODAS|C ?&?A MODAS|C&A|CALCAD|RIACHUELO|\bZARA\b|443 - RS/i], ['Cosméticos', /BELSHOP|BELEZA NA WEB|BOTICARIO|SEPHORA/i], ['Salão e cuidados', null]],
    'Compras e casa': [['Casa e móveis', /^LOJA \d{4}|LEROY|MADEIRA|BRASTEMP|MOBIS/i], ['Compras online', /AMAZON|SHOPEE|MERCADO ?\*|MERCADOLIVRE|TEMU|ALIEXPRESS|MARKETPLACE|MAGALU/i], ['Lojas', /CENTER SHOP|AMERICANAS|SUPERLEGAL/i]],
    'Transporte': [['Uber e 99', /UBER|^99|99APP|99POP/i], ['Estacionamento', /ESTAC|SIGAPAY/i], ['Combustível', /POSTO|SHELL|IPIRANGA/i], ['Carro', /PNEU|AUTO PECAS|OFICINA|MECANIC/i], ['Pedágio', /PEDAGIO|SEM PARAR/i]],
    'Lazer': [['Cinema', /CINEMARK|CINESCAPE|CINEMA/i], ['Jogos', /STEAM|PLAYSTATION|XBOX/i], ['Viagens', /LACADOR|CLICKBUS|PASSAGEM|FLORYBAL|HOTEL|AIRBNB|LATAM|GOL LINHAS/i], ['Eventos', /PARQUE|PATRIMONIO DO 4|OPINIAO|SYMPLA|INGRESSO/i]],
    'Educação': [['Faculdade', /PONTIFICIA|UNIVERSID|FACULDADE/i], ['Cursos', /HASHTAG|KIWIFY|HOTMART|UDEMY|ALURA/i]],
    'Celular e internet': [['Operadora', /CLARO|VIVO|\bTIM\b|OI FIBRA/i]],
    'Seguros e taxas': [['IOF', /^IOF|DEBITO DE IOF/i], ['Seguros', /SEGURO/i], ['Juros e multas', /JUROS|MULTA|ENCARGO/i], ['Tarifas', /ANUIDADE|TARIFA/i]]
  };
  const subAuto = (cat, t) => { if (cat === 'Cartões sem detalhe') return t.f || t.banco || ''; if (cat === 'Contas próprias') return t.o || ''; const l = (SUBS[cat] || []).find(x => x[1] && x[1].test(t.s)); return l ? l[0] : ''; };
  // ---------- assinaturas ----------
  const dMais = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dDif = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
  const mMais = (d, n, dia) => { const m = mesAdd(d.slice(0, 7), n), u = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); return m + '-' + pad(Math.min(dia || +d.slice(8), u)); };
  const renova = (d, ciclo, dia) => ciclo === 'ano' ? mMais(d, 12, dia) : ciclo === 'semana' ? dMais(d, 7) : ciclo === 'tri' ? mMais(d, 3, dia) : mMais(d, 1, dia);
  const porMesDe = (v, ciclo) => ciclo === 'ano' ? v / 12 : ciclo === 'semana' ? v * 52 / 12 : ciclo === 'tri' ? v / 3 : v;
  function assinaturas(txs, hoje, conf) {
    conf = conf || {}; const G = {};
    txs.filter(t => t.k === 'gasto' && !t.n && t.v < 0).forEach(t => { const c = conf[t.ch] || {}; if (c.fora || !(t.cat === 'Assinaturas e apps' || c.inclui)) return; (G[t.ch] = G[t.ch] || []).push(t); });
    const out = [], fecha = (id, L) => {
      L.sort((a, b) => a.d.localeCompare(b.d)); const c = conf[id] || {}, u = L[L.length - 1], dia = +u.d.slice(8), v = r2(-u.v); const gs = L.slice(1).map((t, i) => dDif(L[i].d, t.d)).filter(x => x > 3).sort((a, b) => a - b), g = gs[gs.length >> 1];
      let chute = false, ciclo = c.ciclo || (!g ? (chute = true, v >= 150 ? 'ano' : 'mes') : g < 12 ? 'semana' : g < 50 ? 'mes' : g < 130 ? 'tri' : 'ano');
      let prox = renova(u.d, ciclo, dia), atrasada = false; const esperada = prox, folga = ciclo === 'semana' ? 5 : 12;
      let st = dDif(esperada, hoje) > folga ? 'parada' : 'ativa'; if (c.prox) { prox = c.prox; st = 'ativa'; } if (c.st) st = c.st;
      if (st === 'ativa') while (prox < hoje) { atrasada = !c.prox; prox = renova(prox, ciclo, dia); }
      const val = c.v || v, real = r2(L.reduce((a, t) => a - t.v, 0)), ini = L[0]; let antes = 0; if (c.desde && c.desde < ini.d.slice(0, 7)) antes = r2(mesDif(c.desde, ini.d.slice(0, 7)) * porMesDe(-ini.v, ciclo));
      const muda = L.filter((t, i) => i && Math.abs(t.v - L[i - 1].v) > .03 * Math.abs(L[i - 1].v)).pop();
      out.push({ id, ch: u.ch, nome: c.nome || u.nome, st, ciclo, chute: chute && !c.ciclo && !c.prox, v: val, mes: r2(porMesDe(val, ciclo)), prox, esperada: atrasada ? esperada : '', real, antes, total: r2(real + antes), qtd: L.length, desde: ini.d, ult: u.d, L, banco: u.banco, tipo: u.tipo, subiu: muda ? { de: r2(-L[L.indexOf(muda) - 1].v), para: r2(-muda.v), d: muda.d } : null, voltou: c.st === 'cancelada' && c.em && L.some(t => t.d > c.em) }); };
    Object.entries(G).forEach(([ch, L]) => { const pm = {}; L.forEach(t => (pm[t.d.slice(0, 7)] = pm[t.d.slice(0, 7)] || new Set()).add(Math.round(t.v * 2)));
      if (!Object.values(pm).some(s => s.size > 1)) return fecha(ch, L); const C = []; L.sort((a, b) => a.d.localeCompare(b.d)).forEach(t => { const c = C.find(c => Math.abs(c[0].v - t.v) < .02 * Math.abs(t.v)); c ? c.push(t) : C.push([t]); });
      C.forEach(c => fecha(ch + '#' + Math.round(-c[0].v * 100), c)); });
    Object.entries(conf).filter(([, c]) => c.man).forEach(([id, c]) => { let prox = c.prox || hoje; const dia = +prox.slice(8); const st = c.st || 'ativa'; if (st === 'ativa') while (prox < hoje) prox = renova(prox, c.ciclo, dia); const n = c.desde ? Math.max(0, mesDif(c.desde, hoje.slice(0, 7))) : 0, antes = r2(n * porMesDe(c.v, c.ciclo)); out.push({ id, man: true, nome: c.nome, st, ciclo: c.ciclo, v: c.v, mes: r2(porMesDe(c.v, c.ciclo)), prox, esperada: '', real: 0, antes, total: antes, qtd: 0, desde: c.desde ? c.desde + '-01' : '', ult: '', L: [], banco: '', subiu: null }); });
    return out.sort((a, b) => b.mes - a.mes);
  }
  // cobranças iguais todo mês em outras categorias: podem ser assinatura
  function parecemAssinatura(txs, conf) { const G = {}; txs.filter(t => t.k === 'gasto' && !t.n && t.tipo === 'cartao' && t.cat !== 'Assinaturas e apps' && !((conf || {})[t.ch])).forEach(t => (G[t.ch] = G[t.ch] || []).push(t)); return Object.values(G).filter(L => { const ms = new Set(L.map(t => t.mes)), v = L[0].v; return ms.size >= 3 && ms.size === L.length && L.every(t => Math.abs(t.v - v) < .03 * Math.abs(v)); }).map(L => ({ ch: L[0].ch, nome: L[0].nome, v: r2(-L[L.length - 1].v), n: L.length })); }

  // ---------- necessário, escolha ou dá para cortar ----------
  const NECC = { 'Moradia': 'n', 'Mercado': 'n', 'Saúde e farmácia': 'n', 'Celular e internet': 'n', 'Educação': 'n', 'Seguros e taxas': 'n', 'Transporte': 'n', 'Restaurantes e delivery': 'e', 'Assinaturas e apps': 'e', 'Beleza e roupas': 'e', 'Compras e casa': 'e', 'Lazer': 'e', 'Presentes': 'e' };
  const nivel = (t, conf) => { const c = conf || {}; return t.q || c['r:' + t.ch] || c['c:' + t.cat] || (t.cat === 'Contas próprias' && t.o === 'Caixa' ? 'n' : NECC[t.cat]) || ''; };

  // ---------- notas do mercado ----------
  const GRUPOS = [
    ['Limpeza', /DETERG|SABAO|AMACIANTE|DESINF|ALVEJ|AGUA SANIT|ESPONJA|LIMP|MULTIUSO|SACO LIXO|PANO |LAVA ROUPA|\bOMO\b|\bYPE\b|\bVEJA\b|LUSTRA|INSETIC/, 'n'], ['Higiene', /SABONETE|SHAMPOO|CONDICION|CREME DENTAL|PASTA DENT|ESCOVA|PAPEL HIG|P HIG|DESODOR|ABSORV|FRALDA|COTONETE|ALGODAO|APARELHO BARB|LENCO|HIDRATANTE/, 'n'], ['Pet', /RACAO|\bPET\b|WHISKAS|PEDIGREE|AREIA GATO|SACHE GATO/, 'n'],
    ['Bebidas alcoólicas', /CERVEJ|\bCERV\b|VINHO|VODKA|\bGIN\b|WHISKY|ESPUMANTE|CHOPP|HEINEKEN|SKOL|BRAHMA|CORONA|LICOR|CACHACA/, 'e'], ['Refrigerantes e sucos', /REFRIG|COCA|GUARANA|PEPSI|SPRITE|FANTA|SUCO|NECTAR|ENERGET|RED BULL|MONSTER|\bCHA\b|H2O|AGUA (MIN|COM|SEM|S GAS|C GAS)/, 'e'],
    ['Congelados e prontos', /CONGEL|PIZZA|LASANHA|NUGGET|HAMBURG|EMPANAD|SORVETE|ACAI|PRATO PRONTO|MIOJO|LAMEN|INSTANT/, 'e'], ['Doces e lanches', /CHOCOL|\bCHOC\b|BOMBOM|BALA |BISC|BOLACHA|SALGADINHO|DORITOS|RUFFLES|CHEETOS|SNACK|GOMA|WAFER|PIPOCA|DOCE|SOBREMESA|BOLO|NUTELLA|LEITE COND|OREO|KIT KAT/, 'e'],
    ['Carnes e peixes', /CARNE|FRANGO|\bFGO\b|BOVIN|\bBOV\b|SUIN|PEIXE|TILAPIA|SALMAO|ATUM|SARDINHA|PATINHO|ALCATRA|PICANHA|COXAO|ACEM|LINGUICA|BACON|COXA|PEITO|FILE|COSTEL|MOIDA|CAMARAO/, 'n'], ['Leite e frios', /LEITE|QUEIJO|\bQJO\b|IOGUR|\bIOG\b|MANTEIGA|REQUEIJ|PRESUNTO|MORTAD|CREME DE LEITE|\bNATA\b|MUSSAR|MUCAR|RICOTA|MARGARINA|SALAME|PETIT|DANONE|\bOVOS?\b/, 'n'],
    ['Hortifruti', /BANANA|MACA\b|LARANJA|LIMAO|TOMATE|CEBOLA|BATATA|ALFACE|CENOURA|ALHO|ABACAT|MAMAO|MANGA|\bUVA|MORANGO|BERGAMOTA|MELANCIA|MELAO|\bPERA\b|KIWI|BROCOL|COUVE|ESPINAFRE|PEPINO|PIMENTAO|ABOBR|ABOBORA|BETERRABA|RUCULA|AIPIM|MANDIOCA|GENGIBRE|TEMPERO VERDE|SALSA|CHEIRO|COGUMELO|REPOLHO|VAGEM|MARACUJA|ABACAXI|HORTI/, 'n'], ['Padaria', /\bPAO\b|PAES|BAGUETE|TORRADA|CROISSANT|CACETINHO|WRAP|TORTILH/, 'n'],
    ['Mercearia', /ARROZ|FEIJAO|MASSA|MACARRAO|ESPAGUETE|FARINHA|ACUCAR|\bSAL\b|OLEO|AZEITE|CAFE|MOLHO|EXTRATO|MILHO|ERVILHA|AVEIA|GRANOLA|CEREAL|LENTILHA|GRAO|VINAGRE|MAIONESE|KETCHUP|MOSTARDA|TEMPERO|CALDO|FERMENTO|AMIDO|CREMOGEMA|TAPIOCA|ACHOC|NESCAU|TODDY|CASTANHA|AMENDO|\bMEL\b|GELEIA|ADOCANTE|ERVA MATE|CHIA|AZEITONA|PALMITO|SELETA|CREAM CRACKER/, 'n']];
  // abreviações de cupom, testadas antes das palavras soltas
  const ABREV = [['Doces e lanches', /BATATA PALHA|\bB CER\b|BARRA (DE )?CER|\bSALG\b/], ['Congelados e prontos', /\bPAO (DE )?(QJO|QUEIJO)|PAO DE ALHO/], ['Padaria', /\bPAO\b/], ['Limpeza', /\bP(APEL)? TOALHA|\bL(AV)? (ROUP|LOUC)|LAVA LOUC|\bAG(UA)? SANIT|SACO (DE |P )?LIXO|\bDET\b/], ['Higiene', /\bP H\b|\bPAP HIG|\bGEL D\b|\bCR DENT|\bSAB\b(?! (PO|LIQ ROUP|BARRA|COCO))|\bSH(AMP)? |\bCOND\b|\bDESOD\b|\bESC DENT/],
    ['Bebidas alcoólicas', /\bCV\b|STELLA ARTOIS|BUDWEISER|\bESP\b.*(SEC|RSE|ROSE|BRUT|MOSC|750 ?ML)|\bVH\b|\bVIN\b/], ['Refrigerantes e sucos', /\bAG(UA)? .*(MINERAL|GAS|\d+ ?ML|\d ?L\b)|\bREF\b|\bSUC\b/], ['Leite e frios', /ACTIVIA|\bREQ\b|\bMANT\b|YAKULT/], ['Mercearia', /PASSATA|\bCHAMP\b|CHAMPIGNON|CREME (DE )?AVEIA|LEITE (DE )?COCO|EXT TOM|MOLHO|\bMAC\b|\bBISC SAL/]];
  const semAc = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const chItem = s => norm(s).slice(0, 28), grupoItem = (s, conf) => (conf && conf[chItem(s)]) || ([...ABREV, ...GRUPOS].find(g => g[1].test(semAc(s))) || ['Outros'])[0], nivGrupo = g => (GRUPOS.find(x => x[0] === g) || [0, 0, 'n'])[2];
  // texto do cupom (foto lida ou página da nota) vira itens; a soma confere com o total impresso
  function lerNota(txt, hoje) {
    const N = s => { s = String(s).replace(/\s/g, ''); return /,/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(s); }; const UN = '(UNID|UND|UN|UM|KG|K9|PCT|PC|PT|CX|LT|L|FD|FR|BD|DZ|GF|GL|SC|ML|G|MT|M|BJ|PAR|KIT|EA)';
    let t = String(txt).replace(/\r/g, '').replace(/[|_~]/g, ' ').replace(/(\d)\s?,\s?(\d{2,3})\b/g, '$1,$2'); const itens = []; let fim = false, guarda = '';
    // página da SEFAZ: nome (Código: 1) Qtde.:2 UN: UN Vl. Unit.: 5,49 Vl. Total 10,98
    const web = [...t.matchAll(/([^()\n]{3,80}?)\s*\(\s*C[óo]digo:?\s*[\w.-]*\s*\)\s*Qtde\.?:?\s*([\d.,]+)\s*UN:?\s*(\w+)\s*Vl\.?\s*Unit\.?:?\s*([\d.,]+)\s*Vl\.?\s*Total\s*(?:R\$)?\s*([\d.,]+)/gi)];
    if (web.length) web.forEach(m => itens.push({ s: m[1].replace(/^.*?Vl\.? Total\s*[\d.,]+\s*/i, '').trim(), q: N(m[2]), u: m[3].toUpperCase(), vu: N(m[4]), v: N(m[5]) }));
    else { const re = new RegExp('^(.*?)\\s*(\\d{1,4}(?:[.,]\\d{1,4})?)\\s*' + UN + '\\s*[xX*×]?\\s*(?:R\\$)?\\s*(\\d{1,4}(?:\\.\\d{3})?,\\d{2,3})\\b.*?(\\d{1,3}(?:\\.\\d{3})*,\\d{2})\\s*[A-Z0-9]{0,3}\\s*$', 'i');
      const nome = s => s.replace(/^[^\wÀ-ÿ]+/, '').replace(/^\W*\d{1,3}\s+(?=\d{3,}|[A-Za-z])/, '').replace(/^\W*\d{4,14}\s*[-.]?\s*/, '').replace(/^(?:\S*\d\S*\s+)+(?=[A-Za-zÀ-ÿ]{3})/, '').replace(/\s{2,}/g, ' ').replace(/^[^\wÀ-ÿ]+|[^\wÀ-ÿ%)]+$/g, '').trim(), temNome = s => (s.match(/[A-Za-zÀ-ÿ]/g) || []).length >= 3;
      t.split('\n').forEach(l => { l = l.trim(); if (!l || fim) return; if (/^(QTD\.?|QTDE\.?|QUANT\w*)\s*(TOTAL|DE ITENS|ITENS)|^(SUB)?\s?TOTAL\b|^VALOR (TOTAL|A PAGAR)|^FORMA (DE )?PAG/i.test(l) && itens.length) { fim = true; return; }
        if (/CNPJ|CPF|\bIE\b|INSC|DOCUMENTO|DANFE|NFC-?E|C[ÓO]DIGO\s+DESC|DESCRI[ÇC][ÃA]O|\bRUA\b|\bAV\b|CONSUMIDOR/i.test(l) && !re.test(l)) { guarda = ''; return; }
        const dsc = l.match(/^DESC(?:ONTO)?\b.*?(\d+,\d{2})/i); if (dsc && itens.length) { const u = itens[itens.length - 1]; u.v = r2(u.v - N(dsc[1])); return; }
        const m = l.match(re); if (m) { let s = nome(m[1]); if (!temNome(s)) s = nome(guarda); guarda = ''; const q = N(m[2]), vu = N(m[4]), v = N(m[5]); if (temNome(s) && v > 0) itens.push({ s, q, u: m[3].toUpperCase().replace('K9', 'KG').replace(/^(UNID|UND|UM)$/, 'UN'), vu, v }); return; }
        if (temNome(l)) guarda = l; }); }
    itens.forEach(i => { i.s = i.s.slice(0, 60); }); const T = [...t.matchAll(/(?:VALOR\s+(?:TOTAL|A PAGAR)|TOTAL)\s*(?:R\s?\$)?[^\d\n]*(\d{1,3}(?:\.\d{3})*,\d{2})/gi)].map(m => N(m[1])), pg = t.match(/VALOR\s+A\s+PAGAR[^\d\n]*(\d{1,3}(?:\.\d{3})*,\d{2})/i), soma = r2(itens.reduce((a, i) => a + i.v, 0));
    const total = pg ? N(pg[1]) : T.find(x => Math.abs(x - soma) < .02) ?? (T.length ? Math.max(...T) : soma); const dm = t.match(/(\d{2})\/(\d{2})\/(20\d{2})/); const linhas = t.split('\n').map(x => x.trim()).filter(x => (x.match(/[A-Za-zÀ-ÿ]/g) || []).length > 4 && !/C[óo]digo:|Qtde|Vl\.? ?(Unit|Total)/i.test(x) && !itens.some(i => x.includes(i.s))), loja = (linhas.slice(0, 12).find(x => /LTDA|S\.?A\.?$|COMERC|SUPERM|MERCAD|ATACAD|CIA|EIRELI|FARMA/i.test(x)) || (web.length ? '' : linhas[0]) || '').replace(/CNPJ.*/i, '').replace(/^[^\wÀ-ÿ]+|[^\wÀ-ÿ.)]+$/g, '').slice(0, 40).trim();
    return { loja, d: dm && +dm[2] <= 12 ? `${dm[3]}-${dm[2]}-${dm[1]}` : hoje, total, soma, itens };
  }
  // ---------- notificações de banco: 1ª linha é o app, depois título e texto ----------
  const BANCOSN = [['Flash', /\bflash\b/i], ['Nubank', /nubank|\bnu\b/i], ['Bradesco', /bradesco/i], ['Santander', /santander/i], ['Mercado Pago', /mercado ?pago/i], ['PicPay', /pic ?pay/i], ['Pefisa', /pefisa|pernambucanas/i], ['Itaú', /ita[uú]/i], ['Inter', /\binter\b/i], ['Caixa', /\bcaixa\b/i], ['C6', /\bc6\b/i], ['99Pay', /99 ?pay/i], ['XP', /\bxp\b/i], ['Banco do Brasil', /banco do brasil|\bbb\b/i]];
  // devolve o lançamento, {ign: 1} quando não é movimento de dinheiro, ou null quando não deu para entender
  function lerAviso(bruto) {
    const L = String(bruto).split('\n').map(x => x.trim()).filter(Boolean), app = L[0] || '', tx = L.slice(1).join('\n') || app, u = tx.replace(/\s+/g, ' ');
    const vm = [...u.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g)]; if (!vm.length) return { ign: 1 };
    if (/recusad|negad[ao]|n[aã]o (foi )?(autorizad|aprovad|realizad|conclu)|agendad|cancelad|limite (dispon|liberad|aument|de cr)|empr[eé]stimo|fatura|recebemos (o |seu )?pagamento|vence|cupom|oferta|aproveite|at[eé] R\$|ganhe|simul|cobran[çc]a de|pediu|solicit|saldo (dispon|atual|baixo)/i.test(u) && !/(compra|pix|d[eé]bito)[^.]{0,40}(aprovad|realizad|efetuad|enviad|recebid)/i.test(u)) return { ign: 1 };
    const est = /estorn|reembols|devolvid/i.test(u), ent = est || /recebeu|recebid[ao]|creditad|dep[oó]sito|caiu na|entrou|foi carregad|recarga (do|de) benef|benef[ií]cio (caiu|dispon)/i.test(u), sai = /compra|pagamento|pagou|gast|d[eé]bito|transfer[eê]ncia (enviad|realizad)|transferiu|enviou|enviad[ao]|saque|\bpix\b|transa[çc][aã]o/i.test(u); if (!ent && !sai) return null;
    const v = valor(vm[0][1]); if (!v) return { ign: 1 };
    const b = (BANCOSN.find(x => x[1].test(app)) || BANCOSN.find(x => x[1].test(u)) || [])[0] || (L.length > 1 && app.length <= 24 ? app : 'Outros');
    const fim = '(?=\\s+(?:para o cart|com (?:o )?(?:seu )?cart|no (?:seu )?cart|cart[aã]o|final|[àa]s \\d|em \\d|no valor|valor|foi |aprovad|no dia|dia \\d|no cr[eé]dito|no d[eé]bito|via |com o? ?final|de R\\$|R\\$|- )|\\s*[.,;!|(]\\s|\\s*[.!;]?$)', nome = '([A-Za-zÀ-ÿ0-9][^\\n]{1,60}?)';
    const acha = (...rs) => { for (const r of rs) { const q = new RegExp(r + nome + fim, 'gi'), pre = new RegExp(r, 'iy'); let m; while ((m = q.exec(u))) { pre.lastIndex = m.index; pre.exec(u); q.lastIndex = Math.max(pre.lastIndex, m.index + 1); const s = m[1].trim(); if (/[A-Za-zÀ-ÿ]{2}/.test(s) && !/^(sua?|seu|voc[eê]|at[eé]|cart[aã]o|cr[eé]dito|d[eé]bito|conta|\d+ ?x\b|R\$|parcela|valor|benef|dia\b|sua\b)/i.test(s)) return s; } } return ''; };
    const pix = /\bpix\b|transfer/i.test(u), ben = ent && !est && /benef[ií]cio|recarga|carregad/i.test(u); let s = ben ? 'Benefício ' + b : ent && !est ? acha('\\bde ', '\\bpor ') : pix ? acha('\\bpara ', '\\ba ') : acha('\\bpagamento a ', '\\bpagou (?:a|para) ');
    if (!s) s = acha('estabelecimento:? ', '\\blocal:? ', '\\bna loja ', '\\bem ', '\\bno\\(a\\) ', '\\bno ', '\\bna '); if (!s) { const m = u.slice(vm[0].index + vm[0][0].length).match(/^[\s,.:|-]*([A-Za-zÀ-ÿ][^.|\n]{2,50})/); if (m && !/^(foi|aprovad|no |na |em |com |para |realizad)/i.test(m[1])) s = m[1].replace(/\s+(em|[àa]s|dia) \d.*$/i, '').trim(); }
    if (!s) s = pix ? ent ? 'Pix recebido' : 'Pix enviado' : ent ? 'Crédito ' + b : 'Compra ' + b;
    const pm = u.match(/\bem (\d{1,2}) ?(?:x|vezes|parcelas)\b/i) || u.match(/\b(\d{1,2}) ?x (?:de )?R\$/i), n = pm && +pm[1] > 1 && +pm[1] <= 48 ? +pm[1] : 0, porP = n && /\d ?x (de )?R\$/i.test(u);
    const cart = b !== 'Flash' && !pix && !/d[eé]bito|saque|boleto/i.test(u) && /compra|cart[aã]o|cr[eé]dito/i.test(u) && (!ent || est), fin = (u.match(/final:? ?\*{0,4}(\d{4})/i) || [])[1] || '';
    const o = { banco: b, tipo: cart ? 'cartao' : 'conta', s, v: r2((ent ? 1 : -1) * (n && !porP ? v / n : v)) }; if (n && cart) { o.p = 1; o.n = n; } if (fin) o.fin = fin; if (pix) o.t = ent ? 'Pix recebido' : 'Pix enviado'; return o;
  }
  // em qual fatura cai uma compra: anda de fechamento em fechamento a partir do último conhecido
  function faturaDe(d, lotes, conta) {
    let f = null; Object.values(lotes).forEach(l => { if (contaId(l) !== conta) return; if (l.fecha && (!f || l.mes > f[0])) f = [l.mes, l.fecha]; if (l.prox && (!f || mesAdd(l.mes, 1) > f[0])) f = [mesAdd(l.mes, 1), l.prox]; });
    if (!f) return mesAdd(d.slice(0, 7), 1); let k = 0; while (d >= mMais(f[1], k) && k < 60) k++; while (k > -60 && d < mMais(f[1], k - 1)) k--; return mesAdd(f[0], k);
  }
  // Texto solto (foto lida ou PDF de outro banco): uma linha com data, nome e valor vira lançamento.
  function lerLinhas(txt, hoje) {
    const BK = ['Bradesco', 'Nubank', 'Santander', 'Caixa', 'Itaú', 'Inter', 'Banco do Brasil', 'C6', 'PicPay', 'Mercado Pago', 'Pefisa']; const plano = norm(txt); const topo = norm(txt.slice(0, 600));
    const banco = BK.find(b => topo.includes(norm(b))) || BK.find(b => plano.includes(norm(b))) || ''; const cart = /fatura|mastercard|visa|cart[ãa]o|em aberto/i.test(txt) && !/extrato (da|de) conta|saldo em conta/i.test(txt); const aberta = /em aberto|fatura atual|fatura parcial/i.test(txt);
    const vm = txt.match(/vencimento\D{0,40}(\d{2}\/\d{2}\/\d{4})/i), tm = txt.match(/total\s+(?:para|da fatura|desta fatura|geral)[^\n]*?(-?\d[\d.]*,\d{2})\s*$/im);
    const L = []; txt.split('\n').forEach(l => { const m = l.trim().match(/^\W{0,3}(\d{2})\s?[\/.]\s?(\d{2})(?:[\/.](\d{2,4}))?[.,]?\s+(.+?)\s+(?:USD.*?)?(?:R\s?\$|RS)?\s*([-−+]?\s?(?:R\$)?\s?\d[\d.]*,\s?\d{2})\s*([-−DC])?$/i); if (!m) return; const [, d, me, a, ds, v, f] = m; if (+d > 31 || +me > 12 || !+d || !+me) return;
      let nome = ds.replace(/\s+(?:USD|US\$|R\s?\$|RS)[\s\S]*$/i, '').replace(/[|_—~]+/g, ' ').replace(/^[1l|]\s?(?=IOF)/, '').replace(/IOF ?S ?\/ ?TRANS/, 'IOF S/ TRANS').replace(/\s+/g, ' ').trim(); if (!nome) return; let x = Math.abs(valor(v.replace(/−/g, '-').replace(/,\s/, ',')));
      if (/[-−]/.test(v) || /[-−]/.test(f || '') || (!cart && f === 'D')) x = -x; L.push({ data: a ? `${d}/${me}/${a.length === 2 ? '20' + a : a}` : `${d}/${me}`, descricao: nome, valor: x }); });
    const fin = txt.match(/[xX*•.]{4}[\s.]*(\d{4})\b/);
    return deIA({ banco, tipo: cart ? 'cartao' : 'conta', final: fin ? fin[1] : '', aberta, venc: vm ? vm[1] : null, total: tm ? tm[1] : null, lancamentos: L }, hoje);
  }
  // ---------- duplicados ----------
  const contaId = l => [slug(l.banco), l.tipo, l.conta || ''].filter(Boolean).join('-');
  const loteId = l => contaId(l) + '-' + l.mes;
  const curta = s => norm(s).slice(0, 12);
  const mesmoTexto = (a, b) => { a = norm(a); b = norm(b); const n = Math.min(a.length, b.length, 12); return n > 2 && a.slice(0, n) === b.slice(0, n); };
  const lista = l => Object.entries(l.txs || {}).map(([id, t]) => ({ ...t, id }));

  // Fatura em aberto não mostra "3/12": deduz pela compra igual na fatura anterior.
  function inferirParcelas(grupo, lotes) {
    if (grupo.tipo !== 'cartao' || !grupo.mes) return;
    const ant = Object.values(lotes).filter(l => contaId(l) === contaId(grupo) && l.mes < grupo.mes);
    const usados = new Set();
    grupo.txs.forEach(t => { if (t.n) return; let m = null;
      ant.forEach(l => lista(l).forEach(x => { const lida = x.d.slice(8) === t.d.slice(8) && Math.abs(x.v - t.v) < .005 && mesDif(t.d.slice(0, 7), grupo.mes) > 2; if (!x.n || (x.d !== t.d && !lida) || !mesmoTexto(x.s, t.s) || Math.abs(x.v - t.v) > 1 || usados.has(x.id)) return; const p = x.p + mesDif(l.mes, grupo.mes); if (p <= x.n && (!m || l.mes > m.mes)) m = { p, n: x.n, mes: l.mes, id: x.id, d: x.d }; }));
      if (m) { t.d = m.d; t.p = m.p; t.n = m.n; t.i = 1; usados.add(m.id); } });
  }
  // Extrato de conta pode atravessar meses: um lote por mês.
  function porMes(g) {
    if (g.tipo === 'cartao') return [g]; const m = {}; g.txs.forEach(t => (m[t.d.slice(0, 7)] = m[t.d.slice(0, 7)] || []).push(t));
    const ks = Object.keys(m).sort(); return ks.map(k => { const x = { ...g, mes: k, txs: m[k] }; if (!g.saldoEm || g.saldoEm.slice(0, 7) !== k) { if (k !== ks[ks.length - 1]) { delete x.saldo; delete x.saldoEm; } } return x; });
  }
  function planejar(g, lotes) {
    inferirParcelas(g, lotes); const id = loteId(g), atual = lotes[id]; const usados = new Set();
    const cand = []; Object.entries(lotes).forEach(([lid, l]) => { if (contaId(l) === contaId(g)) lista(l).forEach(t => cand.push({ ...t, d: t.d0 || t.d, v: t.v0 ?? t.v, lid, mes: l.mes })); });
    const vezes = {}; const rows = g.txs.map(t => { const base = [contaId(g), t.d, t.v.toFixed(2), curta(t.s), t.p || ''].join('|'); vezes[base] = (vezes[base] || 0) + 1; return { t, id: 't' + hash(base + '#' + vezes[base]), st: null }; });
    rows.forEach(r => { const t = r.t; const m = cand.find(x => !usados.has(x.lid + x.id) && x.d === t.d && Math.abs(x.v - t.v) < .005 && mesmoTexto(x.s0 || x.s, t.s) && (x.p === t.p || (x.mes === g.mes && (!x.n || !t.n || x.i || t.i)))); if (m) { usados.add(m.lid + m.id); r.st = 'igual'; r.par = m; } });
    rows.forEach(r => { if (r.st) return; const t = r.t; const m = !(t.n && t.p > 1) && cand.find(x => !usados.has(x.lid + x.id) && !(x.n && x.p > 1) && Math.abs(x.v - t.v) < .005 && dias(x.d, t.d) <= 3); if (m) { usados.add(m.lid + m.id); r.st = 'talvez'; r.par = m; } else r.st = 'novo'; });
    const some = atual && atual.aberta && !g.aberta ? lista(atual).filter(t => !t.m && !usados.has(id + t.id)) : [];
    const soma = r2(g.txs.reduce((a, t) => a + t.v, 0));
    return { g, id, rows, some, soma, confere: g.tipo === 'cartao' && g.total != null ? Math.abs(-soma + (g.anterior != null ? g.anterior - (g.pago || 0) : 0) - g.total) < .011 : null };
  }
  // aceitos: ids de linhas "talvez" que a pessoa quer importar mesmo assim
  function aplicar(pl, lotes, aceitos, agora) {
    const g = pl.g, velho = lotes[pl.id]; const l = velho ? JSON.parse(JSON.stringify(velho)) : { txs: {} };
    for (const k of ['banco', 'tipo', 'conta', 'mes', 'venc', 'fecha', 'prox', 'total', 'limite', 'usado', 'futuras', 'saldo', 'saldoEm', 'aberta', 'anterior', 'pago']) if (g[k] != null && !(k === 'saldo' && velho && velho.saldoEm > g.saldoEm) && !(k === 'saldoEm' && velho && velho.saldoEm > g.saldoEm)) l[k] = g[k];
    if (g.tipo === 'cartao' && g.total == null) l.total = r2(-pl.rows.reduce((a, r) => a + r.t.v, 0)); if (g.tipo === 'cartao') l.aberta = !!g.aberta;
    l.em = agora; l.arq = g.arq || ''; delete l.parcial; pl.some.forEach(t => delete l.txs[t.id]); let novos = 0;
    pl.rows.forEach(r => {
      if (r.st === 'igual' || (r.st === 'talvez' && !aceitos.has(r.id))) { const x = r.par.lid === pl.id && l.txs[r.par.id]; if (x && r.t.n && (!x.n || x.i)) { x.p = r.t.p; x.n = r.t.n; if (r.t.i) x.i = 1; else delete x.i; } if (x && x.m) delete x.m; return; }
      const t = {}; for (const k in r.t) if (r.t[k] != null && r.t[k] !== '') t[k] = r.t[k]; let id = r.id; while (l.txs[id]) id += 'x'; l.txs[id] = t; novos++;
    });
    return { lote: l, novos };
  }

  // ---------- visão consolidada ----------
  function montar(lotes, cfg) {
    const regras = (cfg && cfg.regras) || {}, nomes = (cfg && cfg.nomes) || {}; const ls = Object.values(lotes);
    const bancoConta = new Set(ls.filter(l => l.tipo === 'conta').map(l => norm(l.banco))); const faturas = ls.filter(l => l.tipo === 'cartao');
    const txs = []; Object.entries(lotes).forEach(([lid, l]) => lista(l).forEach(t => {
      const cat = categoria(t, regras); let k = t.v < 0 || l.tipo === 'cartao' ? 'gasto' : 'receita'; const mm = l.tipo === 'conta' && t.d0 ? t.d.slice(0, 7) : l.mes;
      if (t.z || NEUTRAS.includes(cat)) k = 'neutro';
      else if (t.f && faturas.some(f => norm(f.banco) === norm(t.f) && f.total != null && Math.abs(f.total + t.v) < .011)) k = 'neutro';
      else if (t.o && bancoConta.has(norm(t.o))) k = 'neutro';
      txs.push({ ...t, lid, mes: mm, banco: l.banco, tipo: l.tipo, conta: contaId(l), nome: t.e || nomes[chave(t)] || nomeBom(t.s), cat, k, ch: chave(t), aberta: !!l.aberta, au: !t.c && !regras[chave(t)],
        mv: l.tipo === 'cartao' && cfg && cfg.modo === 'compra' ? (t.n ? mesAdd(l.mes, -1) : t.d.slice(0, 7)) : mm });
    }));
    txs.sort((a, b) => b.d.localeCompare(a.d) || a.v - b.v);
    return txs;
  }
  function resumo(txs, mes) {
    const M = txs.filter(t => t.mv === mes); const s = { entrou: 0, saiu: 0, cats: {}, bancos: {}, ent: {}, n: M.length };
    M.forEach(t => { if (t.k === 'receita') { s.entrou += t.v; s.ent[t.nome] = (s.ent[t.nome] || 0) + t.v; } else if (t.k === 'gasto') { s.saiu -= t.v; s.cats[t.cat] = (s.cats[t.cat] || 0) - t.v; const b = t.banco + (t.tipo === 'cartao' ? ' cartão' : ' conta'); s.bancos[b] = (s.bancos[b] || 0) - t.v; } });
    s.entrou = r2(s.entrou); s.saiu = r2(s.saiu); s.sobra = r2(s.entrou - s.saiu); return s;
  }
  function parcelas(txs) {
    const G = {}; txs.filter(t => t.n).forEach(t => { const k = [t.conta, t.d, curta(t.s), t.n].join('|'); (G[k] = G[k] || []).push(t); }); const out = [];
    // duas compras iguais no mesmo dia viram séries separadas
    Object.values(G).forEach(a => { const S = []; a.sort((x, y) => x.p - y.p || x.v - y.v).forEach(t => { const s = S.find(s => !s.some(x => x.p === t.p) && Math.abs(s[0].v - t.v) <= 1); s ? s.push(t) : S.push([t]); });
      S.forEach(s => { const u = s[s.length - 1]; const falta = u.n - u.p; out.push({ nome: u.nome, cat: u.cat, banco: u.banco, conta: u.conta, d: u.d, p: u.p, n: u.n, v: r2(-u.v), mes: u.mes, falta, resta: r2(falta * -u.v), fim: mesAdd(u.mes, falta), i: !!u.i }); }); });
    return out.sort((a, b) => b.resta - a.resta);
  }
  function parcelasNoMes(ps, mes) { return ps.filter(s => mes > s.mes && mes <= s.fim); }

  function recorrentes(txs, hoje, cfg) {
    const cur = hoje.slice(0, 7), forca = (cfg && cfg.rec) || {}; const G = {};
    txs.filter(t => !t.n && t.k !== 'neutro' && !t.m && t.mes >= mesAdd(cur, -3) && t.mes <= mesAdd(cur, 1)).forEach(t => { const k = [t.conta, t.v > 0 ? '+' : '-', t.ch].join('|'); (G[k] = G[k] || []).push(t); });
    const out = []; Object.values(G).forEach(a => {
      const f = forca[a[0].ch]; if (f === false) return; const fix = FIXAS.includes(a[0].cat), livre = f === true || a[0].f; const tol = livre ? 9 : fix ? .2 : .03; const C = [];
      a.slice().sort((x, y) => x.d.localeCompare(y.d)).forEach(t => { const c = C.find(c => { const u = c[c.length - 1]; const dd = Math.abs(+u.d.slice(8) - +t.d.slice(8)), dia = Math.min(dd, 31 - dd); return Math.abs(u.v - t.v) <= tol * Math.abs(u.v) && (livre || (u.mes !== t.mes && (t.tipo === 'conta' && !fix ? true : dia <= (fix ? 7 : 3)))); }); c ? c.push(t) : C.push([t]); });
      C.forEach(c => { const ms = [...new Set(c.map(t => t.mes))].sort(); const u = c[c.length - 1]; const ult = u.tipo === 'cartao' ? ms[ms.length - 1] >= cur : ms[ms.length - 1] >= (+hoje.slice(8) > 20 ? cur : mesAdd(cur, -1));
        const min = f === true ? 1 : !fix && !u.f ? 3 : 2; if (ms.length < min || (!ult && f !== true)) return;
        const med = livre ? c.reduce((s, t) => s + t.v, 0) / ms.length : u.v; out.push({ nome: u.nome, ch: u.ch, cat: u.cat, banco: u.banco, conta: u.conta, tipo: u.tipo, v: r2(med), dia: +u.d.slice(8), ms, ids: c.map(t => t.lid + t.id), noAberto: ms.includes(mesAdd(cur, 1)) }); });
    });
    return out.sort((a, b) => a.v - b.v);
  }
  function prever(txs, lotes, hoje, cfg, n = 6) {
    const cur = hoje.slice(0, 7), rec = recorrentes(txs, hoje, cfg), ps = parcelas(txs); const doRec = new Set(rec.flatMap(r => r.ids));
    const hist = [2, 1, 0].map(k => mesAdd(cur, -k)).filter(m => txs.some(t => t.mes === m && !t.m)); const nh = hist.length || 1;
    const vari = (tp, c) => r2(txs.filter(t => t.tipo === tp && (!c || t.conta === c) && t.k === 'gasto' && !t.n && !t.m && hist.includes(t.mes) && !doRec.has(t.lid + t.id)).reduce((a, t) => a - t.v, 0) / nh);
    const vc = vari('cartao'), va = vari('conta'); const cont = {}; Object.values(lotes).filter(l => l.tipo === 'conta' && l.saldo != null).forEach(l => { const k = contaId(l); if (!cont[k] || l.saldoEm > cont[k].saldoEm) cont[k] = l; });
    let saldo = r2(Object.values(cont).reduce((a, l) => a + l.saldo, 0)); const ini = saldo; const cartoes = [...new Set(Object.values(lotes).filter(l => l.tipo === 'cartao').map(contaId))];
    const pixAv = r2(txs.filter(t => t.cat === 'Pix recebidos' && t.k === 'receita' && !t.m && hist.includes(t.mes) && !doRec.has(t.lid + t.id)).reduce((a, t) => a + t.v, 0) / nh); const mais = cfg && cfg.pixAvulso ? pixAv : 0;
    const ms = []; for (let k = 1; k <= n; k++) { const mes = mesAdd(cur, k); const o = { mes, parc: 0, fixo: 0, vari: va, plan: 0, entra: mais, aberta: 0 };
      const cobertas = cartoes.filter(c => Object.values(lotes).some(l => contaId(l) === c && l.mes === mes && !lista(l).every(t => t.m)));
      txs.filter(t => t.mes === mes && t.k !== 'neutro').forEach(t => { if (t.k === 'receita') o.entra += t.v; else if (t.m) o.plan -= t.v; else if (t.n) o.parc -= t.v; else if (doRec.has(t.lid + t.id)) o.fixo -= t.v; else if (t.tipo === 'cartao') o.aberta -= t.v; });
      cartoes.filter(c => !cobertas.includes(c)).forEach(c => { o.vari += vari('cartao', c); });
      parcelasNoMes(ps, mes).forEach(s => { if (!cobertas.includes(s.conta)) o.parc += s.v; });
      rec.forEach(r => { if (r.ms.includes(mes)) return; if (r.v > 0 && r.tipo === 'conta') o.entra += r.v; else o.fixo -= r.v; });
      for (const q of ['parc', 'fixo', 'vari', 'plan', 'entra', 'aberta']) o[q] = r2(o[q]); o.sai = r2(o.parc + o.fixo + o.vari + o.plan + o.aberta); saldo = r2(saldo + o.entra - o.sai); o.saldo = saldo; ms.push(o); }
    return { ms, rec, ini, vc, va, hist, pixAv };
  }
  root.Fin = { assinaturas, parecemAssinatura, renova, dDif, dMais, mMais, nivel, GRUPOS, chItem, grupoItem, nivGrupo, lerNota, lerAviso, faturaDe, SUBS, subAuto, MESES, CATS, NEUTRAS, r2, norm, slug, mesAdd, mesDif, mesNome, valor, hash, chave, nomeCurto, nomeBom, categoria, lerBradesco, lerNubankCartao, lerPefisa, lerNubankConta, lerCSV, lerOFX, lerLinhas, deIA, contaId, loteId, porMes, planejar, aplicar, montar, resumo, parcelas, parcelasNoMes, recorrentes, prever, lista };
})(typeof window !== 'undefined' ? window : globalThis);
