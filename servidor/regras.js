// O que está na hora de avisar. Tudo em minutos do relógio local, para não depender de fuso.
export const min = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +(h || '0').slice(0, 2), +(h || '0:0').slice(3, 5)) / 6e4;
export const soma = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
const difD = (a, b) => (min(b) - min(a)) / 1440, sem = d => new Date(min(d) * 6e4).getUTCDay();
const ultimo = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
export function cai(ev, d) {
  if (!ev.d || d < ev.d || (ev.ate && d > ev.ate)) return false;
  if (d === ev.d) return true;
  if (ev.r === 'dia') return true;
  if (ev.r === 'semana') return difD(ev.d, d) % 7 === 0;
  const dia = +ev.d.slice(8), certo = +d.slice(8) === Math.min(dia, ultimo(d));
  if (ev.r === 'mes') return certo;
  if (ev.r === 'ano') return certo && d.slice(5, 7) === ev.d.slice(5, 7);
  return false;
}
export const tomaEm = (m, d) => !m.sos && !m.fora && (!m.ini || d >= m.ini) && (!m.fim || d <= m.fim) && (!m.dias || m.dias.includes(sem(d)));
// dias de estoque que restam, pelo que a pessoa cadastrou
export function acaba(m, pul = () => 0) {
  if (!m.est || !m.comp || m.sos || !(m.hs || []).length || !(m.qtd > 0)) return '';
  let r = m.est, d = m.comp, g = 0;
  while (g++ < 1500) { if (tomaEm(m, d)) { r -= m.qtd * (m.hs.length - pul(d)); if (r < 1e-9) return d; } d = soma(d, 1); }
  return '';
}
const FOLGA = 10; // minutos de tolerância se o servidor atrasar
// u: { id, priv: {colecao:{id:dados}}, com: idem, membros }, agora: {d,h}
export function avisos(u, agora) {
  const t = min(agora.d, agora.h), o = [], na = m => t >= m && t < m + FOLGA, P = u.priv, C = u.com, cf = (P.config || {}).avisos || {};
  const poe = (k, titulo, corpo, url) => o.push({ chave: `${u.id}|${k}`, titulo, corpo, url });
  const tomou = (id, d, h) => ((P.tomados || {})[d.slice(0, 7)] || { L: {} }).L?.[`${d}|${id}|${h}`];
  for (const [id, m] of Object.entries(P.remedios || {})) {
    if (m.fora) continue;
    for (const d of [soma(agora.d, -1), agora.d, soma(agora.d, 1)]) if (m.av !== 'nao' && tomaEm(m, d)) for (const h of m.hs || []) {
      if (tomou(id, d, h)) continue; const b = min(d, h) - (+m.av || 0), nome = m.mostra ? m.n : 'Hora do seu remédio';
      if (na(b)) poe(`rem|${id}|${d}|${h}`, nome, `${h}${m.mostra && m.dose ? ', ' + m.dose : ''}`, '#remedios');
      if (+m.rep) for (let i = 1; i <= 3; i++) if (na(min(d, h) + i * +m.rep)) poe(`rem|${id}|${d}|${h}|${i}`, nome, `Era às ${h} e ainda não foi marcado`, '#remedios');
    }
    if (+m.avFim && na(min(agora.d, '09:00'))) { const f = acaba(m, d => m.hs.filter(h => String(tomou(id, d, h) || '').startsWith('nao')).length), n = f && difD(agora.d, f); if (f && n >= 0 && n <= +m.avFim) poe(`fim|${id}|${m.comp}|${m.est}|${n <= 2 ? n : 'x'}`, m.mostra ? `${m.n} está acabando` : 'Um remédio está acabando', n === 0 ? 'Pode acabar hoje' : `Pode acabar em ${n} ${n === 1 ? 'dia' : 'dias'}`, '#remedios'); }
  }
  // agenda e tarefas: av em minutos antes; 'vespera' às 20h; 'manha' às 9h do dia
  const compromisso = (k, x, d, titulo, url) => { if (!x.av || x.av === 'nao') return; const b = x.av === 'vespera' ? min(soma(d, -1), '20:00') : x.av === 'manha' || !x.h ? min(d, '09:00') : min(d, x.h) - +x.av; if (na(b)) poe(`${k}|${d}|${x.h || ''}|${x.av}`, titulo, `${d === agora.d ? 'Hoje' : d === soma(agora.d, 1) ? 'Amanhã' : d.slice(8) + '/' + d.slice(5, 7)}${x.h ? ' às ' + x.h : ''}${x.lo ? ', ' + x.lo : ''}`, url); };
  for (const col of [P, C]) {
    for (const [id, e] of Object.entries(col.agenda || {})) for (let i = 0; i <= 2; i++) { const d = soma(agora.d, i); if (cai(e, d)) compromisso('ag|' + id, e, d, e.t, '#agenda'); }
    for (const [id, x] of Object.entries(col.tarefas || {})) if (!x.f && x.d && x.st !== 'ped' && x.st !== 'nao' && (col === P || !x.q || quem(x.q, u.membros) === u.id)) compromisso('ta|' + id, x, x.d, x.t, '#tarefas');
  }
  // saúde: o aviso não diz qual é a consulta
  for (const [id, x] of Object.entries(P.cuidados || {})) if (!x.f && x.d) compromisso('cd|' + id, { ...x, lo: '' }, x.d, { consulta: 'Você tem uma consulta', exame: 'Você tem um exame' }[x.tp] || 'Lembrete de cuidado', '#saude');
  // humor: pergunta de manhã e de tarde, nos horários que a pessoa escolheu
  if (cf.perg !== 0) for (const [k, h, t] of [['m', cf.hm || '09:00', 'Como você está hoje?'], ['t', cf.ht || '15:00', 'E agora, como você está?']]) if (na(min(agora.d, h))) poe(`humor${k}|${agora.d}`, t, 'Toque para escolher a sua carinha', '#humor');
  // foguinho: só se a casa tem rotina e ninguém registrou nada hoje
  const hc = cf.hcasa || '20:00';
  if (cf.casa !== 0 && (Object.keys(C.rotina || {}).length || Object.keys(C.plano || {}).length) && na(min(agora.d, hc))) { const fez = Object.values(C.feitos || {}).some(m => Object.values(m.L || {}).some(x => x.d === agora.d)); if (!fez) poe(`fogo|${agora.d}`, 'O foguinho da casa está quase apagando', 'Uma tarefa rápida já mantém ele aceso', '#lar'); }
  return o;
}
export const quem = (q, M) => q === 'outra' ? (M[1] || {}).user_id || 'outra' : q;
