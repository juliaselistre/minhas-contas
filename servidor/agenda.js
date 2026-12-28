// Lê e escreve agenda no formato iCal. Datas saem no horário de São Paulo.
const TZ = 'America/Sao_Paulo', FMT = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const local = j => { const p = Object.fromEntries(FMT.formatToParts(j).map(x => [x.type, x.value])); return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` }; };
const soma = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
export const urlBoa = u => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' && x.hostname === 'calendar.google.com' && !x.port && /^\/calendar\/ical\/[^/]+\/(private-[0-9a-zA-Z]+|public)\/basic\.ics$/.test(x.pathname) ? x.origin + x.pathname : null; } catch { return null; } };
export function lerIcs(ICAL, texto, de, ate, max = 1500) {
  const raiz = new ICAL.Component(ICAL.parse(texto)), out = [];
  for (const z of raiz.getAllSubcomponents('vtimezone')) { const t = new ICAL.Timezone(z); if (!ICAL.TimezoneService.has(t.tzid)) ICAL.TimezoneService.register(t.tzid, t); }
  const V = raiz.getAllSubcomponents('vevent').map(c => new ICAL.Event(c)), base = {}, ex = [];
  for (const e of V) if (e.isRecurrenceException()) ex.push(e); else base[e.uid] = e;
  const soltos = ex.filter(e => { const b = base[e.uid]; if (b) { b.relateException(e); return false; } return true; });
  const poe = (e, i, f) => {
    if (e.component.getFirstPropertyValue('status') === 'CANCELLED' || out.length >= max) return;
    const t = String(e.summary || 'Ocupada').slice(0, 200), lo = String(e.location || '').slice(0, 160);
    if (i.isDate) { let d = i.toString().slice(0, 10), z = f ? soma(f.toString().slice(0, 10), -1) : d, n = 0; if (z < d) z = d; while (d <= z && n++ < 62) { if (d >= de && d <= ate) out.push({ t, d, h: '', hf: '', lo }); d = soma(d, 1); } return; }
    const a = local(i.toJSDate()), b = f && local(f.toJSDate()); if (a.d < de || a.d > ate) return;
    out.push({ t, d: a.d, h: a.h, hf: b && b.d === a.d && b.h !== a.h ? b.h : '', lo });
  };
  for (const e of [...Object.values(base), ...soltos]) try {
    if (!e.isRecurring()) { poe(e, e.startDate, e.endDate); continue; }
    const it = e.iterator(); let n = 0, x;
    while ((x = it.next()) && n++ < 6000) { if (x.toString().slice(0, 10) > soma(ate, 1)) break; if (x.toString().slice(0, 10) < soma(de, -62)) continue; const o = e.getOccurrenceDetails(x); poe(o.item, o.startDate, o.endDate); }
  } catch { /* um evento estranho não derruba os outros */ }
  return out.sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
}
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const dobra = l => { const b = new TextEncoder().encode(l); if (b.length <= 74) return l; let o = '', a = '', n = 0; for (const c of l) { const k = new TextEncoder().encode(c).length; if (n + k > 73) { o += (o ? '\r\n ' : '') + a; a = ''; n = 0; } a += c; n += k; } return o + '\r\n ' + a; };
export function fazIcs(L, agora = new Date()) {
  const st = agora.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', R = { dia: 'DAILY', semana: 'WEEKLY', mes: 'MONTHLY', ano: 'YEARLY' }, l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nosso Mundo//PT', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Nosso Mundo', 'X-WR-TIMEZONE:' + TZ, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'BEGIN:VTIMEZONE', 'TZID:' + TZ, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE'];
  for (const e of L) { if (!/^\d{4}-\d{2}-\d{2}$/.test(e.d || '')) continue; const d = e.d.replace(/-/g, ''), hh = h => h.replace(':', '') + '00';
    l.push('BEGIN:VEVENT', `UID:${esc(e.id)}@nossomundo`, 'DTSTAMP:' + st);
    if (/^\d{2}:\d{2}$/.test(e.h || '')) { l.push(`DTSTART;TZID=${TZ}:${d}T${hh(e.h)}`); if (/^\d{2}:\d{2}$/.test(e.hf || '') && e.hf > e.h) l.push(`DTEND;TZID=${TZ}:${d}T${hh(e.hf)}`); else l.push('DURATION:PT1H'); }
    else l.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${soma(e.d, 1).replace(/-/g, '')}`);
    if (R[e.r]) { const u = e.ate ? ';UNTIL=' + e.ate.replace(/-/g, '') + (e.h ? 'T235959Z' : '') : '', dia = +e.d.slice(8); l.push(`RRULE:FREQ=${R[e.r]}${e.r === 'mes' && dia > 28 ? `;BYMONTHDAY=${Array.from({ length: dia - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : ''}${u}`); }
    l.push('SUMMARY:' + esc(e.t)); if (e.lo) l.push('LOCATION:' + esc(e.lo)); if (e.x) l.push('DESCRIPTION:' + esc(e.x)); l.push('END:VEVENT'); }
  l.push('END:VCALENDAR'); return l.map(dobra).join('\r\n') + '\r\n';
}
