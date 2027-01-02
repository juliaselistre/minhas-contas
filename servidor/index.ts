import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import ICAL from "npm:ical.js@2.1.0";
import { avisos } from "./regras.js";
import { fazIcs, lerIcs, urlBoa } from "./agenda.js";
import { lerPagina, urlNota } from "./nota.js";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CO = { "access-control-allow-origin": "https://juliaselistre.github.io", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info", "access-control-allow-methods": "POST, GET, OPTIONS", "cache-control": "no-store" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CO, "content-type": "application/json" } });
const HUM = ["Feliz", "Animada", "Calma", "Apaixonada", "Cansada", "Ansiosa", "Triste", "Irritada", "Safada", "Arisca", "Borocoxô"], HUMD: Record<string, string> = { "Borocoxô": "Desanimada, meio murcha", Arisca: "De boa, mas não mexe comigo" };
const ok = (r: any) => { if (r.error) throw r.error; return r.data; };
const agora = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` }; };

// as chaves de envio nascem aqui e nunca saem do servidor
let chaves: any;
async function vapid() {
  if (chaves) return chaves;
  let r = ok(await sb.from("mundo_segredos").select("valor").eq("chave", "vapid").maybeSingle());
  if (!r) { await sb.from("mundo_segredos").insert({ chave: "vapid", valor: JSON.stringify(webpush.generateVAPIDKeys()) }); r = ok(await sb.from("mundo_segredos").select("valor").eq("chave", "vapid").single()); }
  chaves = JSON.parse(r.valor); webpush.setVapidDetails("https://juliaselistre.github.io/minhas-contas/", chaves.publicKey, chaves.privateKey); return chaves;
}
async function manda(uid: string, m: { titulo: string; corpo: string; url?: string; tag?: string }) {
  await vapid(); const L = ok(await sb.from("mundo_aparelhos").select("endpoint,p256dh,auth").eq("user_id", uid)); let n = 0; const st: number[] = [];
  await Promise.all(L.map(async (a: any) => {
    try { const r = await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(m), { TTL: 3600, urgency: "high", timeout: 8000 }); n++; st.push(r.statusCode); }
    catch (e: any) { st.push(e.statusCode || 0); if (e.statusCode === 404 || e.statusCode === 410) await sb.from("mundo_aparelhos").delete().eq("endpoint", a.endpoint); }
  }));
  return { n, st };
}
// m: carinha nova (ou nada, para só escrever o motivo); x: motivo. Devolve o que ficou, ou null se nada mudou
async function humor(uid: string, novo: string | undefined, motivo: string | undefined) {
  const e = ok(await sb.from("mundo_membros").select("espaco").eq("user_id", uid).single()).espaco, a = agora();
  const v = ok(await sb.from("mundo_dados").select("dados").eq("espaco", e).eq("colecao", "humor").eq("id", uid).maybeSingle())?.dados || {}, m = novo || v.m, x = motivo ?? (m === v.m ? v.x || "" : "");
  if (!m || (m === v.m && x === (v.x || ""))) return null;
  const h = Object.fromEntries(Object.entries({ ...(v.h || {}), [a.d]: m }).sort().slice(-40));
  ok(await sb.from("mundo_dados").upsert({ espaco: e, colecao: "humor", id: uid, dados: { m, x, em: new Date().toISOString(), h }, atualizado_em: new Date().toISOString() }));
  return { m, x, avisa: m !== v.m || !!x };
}
// recado para a outra pessoa, se ela não desligou esse tipo de aviso
async function avisaOutra(uid: string, b: { tipo: string; texto?: unknown; nota?: unknown }) {
  const eu = ok(await sb.from("mundo_membros").select("espaco,nome").eq("user_id", uid).single());
  const { count } = await sb.from("mundo_enviados").select("chave", { count: "exact", head: true }).eq("user_id", uid).like("chave", "msg|%").gte("em", new Date(Date.now() - 36e5).toISOString()); if ((count || 0) >= 40) return { n: 0 };
  const o = ok(await sb.from("mundo_membros").select("user_id").eq("espaco", eu.espaco).neq("user_id", uid).maybeSingle()); if (!o) return { n: 0 };
  // fica em Notificações mesmo que o aviso no celular esteja desligado; o humor é registrado pelo próprio banco
  if (["carinho", "tarefa", "feita", "casa", "aceita", "negada", "adiada", "naofeita"].includes(b.tipo)) { const r = await sb.from("mundo_recados").insert({ espaco: eu.espaco, de: uid, tipo: b.tipo, x: (String(b.texto || "").slice(0, 140) + (["negada", "adiada", "naofeita"].includes(b.tipo) && b.nota ? `. ${String(b.nota).slice(0, 200)}` : "")) || null }); if (r.error) console.error(r.error); }
  const cf = ok(await sb.from("financas_dados").select("dados").eq("dono", o.user_id).eq("colecao", "config").eq("id", "avisos").maybeSingle())?.dados || {}, x = String(b.texto || "").slice(0, 140), N = eu.nome;
  const T: any = { humor: [`${N} está ${x.toLowerCase()}`, String(b.nota || "").slice(0, 140) || HUMD[x] || "Toque para ver", "#nos", cf.humor], carinho: [`${N} te mandou um carinho`, x || "Só porque sim", "#nos", cf.humor], tarefa: [`${N} te pediu uma tarefa`, x, "#tarefas", cf.tarefa], aceita: [`${N} aceitou seu pedido`, x, "#tarefas", cf.tarefa], negada: [`${N} não pode: ${x}`, String(b.nota || "").slice(0, 200), "#tarefas", cf.tarefa], feita: [`${N} fez o que você pediu`, x, "#tarefas", cf.tarefa], adiada: [`${N} adiou uma tarefa`, x + (b.nota ? `. ${String(b.nota).slice(0, 160)}` : ""), "#tarefas", cf.tarefa], naofeita: [`${N} não fez uma tarefa`, x + (b.nota ? `. ${String(b.nota).slice(0, 160)}` : ""), "#tarefas", cf.tarefa], casa: [`${N} cuidou da casa`, x, "#lar", cf.feito] };
  if (b.tipo === "humor" && x === "Safada") T.humor = [`${N} mudou a carinha`, "Toque para ver", "#nos", cf.humor]; // discreto na tela bloqueada
  const t = T[b.tipo]; if (!t || t[3] === 0) return { n: 0 };
  await sb.from("mundo_enviados").insert({ chave: `msg|${crypto.randomUUID()}`, user_id: uid });
  return await manda(o.user_id, { titulo: t[0], corpo: t[1], url: t[2], tag: b.tipo });
}
// Google Agenda: lê o endereço secreto da própria pessoa e guarda só os eventos perto de hoje
const dias = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
async function leGoogle(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!/(^|\.)(google\.com|googleusercontent\.com)$/.test(new URL(r.url).hostname)) { await r.body?.cancel(); throw new Error("link"); } if (!r.ok) { await r.body?.cancel(); throw new Error(r.status === 404 || r.status === 403 ? "link" : "google"); }
  const L: Uint8Array[] = []; let n = 0; for await (const p of r.body!) { n += p.length; if (n > 8e6) throw new Error("grande"); L.push(p); }
  const b = new Uint8Array(n); let k = 0; for (const p of L) { b.set(p, k); k += p.length; } const t = new TextDecoder().decode(b); if (!t.startsWith("BEGIN:VCALENDAR")) throw new Error("link");
  const h = agora().d; return lerIcs(ICAL, t, dias(h, -31), dias(h, 370));
}
async function google(uid: string, b: any) {
  if (b.tirar) { ok(await sb.from("mundo_agendas").update({ url: null, eventos: null, lido_em: null }).eq("user_id", uid)); return { ligado: false, eventos: [] }; }
  if (b.url !== undefined) { const url = urlBoa(b.url); if (!url) return { erro: "link" }; let eventos; try { eventos = await leGoogle(url); } catch (e: any) { return { erro: e.message === "link" ? "link" : "google" }; } const lido_em = new Date().toISOString(); ok(await sb.from("mundo_agendas").upsert({ user_id: uid, url, eventos, lido_em })); return { ligado: true, eventos, lido: lido_em }; }
  const a = ok(await sb.from("mundo_agendas").select("url,eventos,lido_em").eq("user_id", uid).maybeSingle()); if (!a?.url) return { ligado: false, eventos: [] };
  if (Date.now() - Date.parse(a.lido_em || 0) < (b.agora ? 2e4 : 6e5)) return { ligado: true, eventos: a.eventos || [], lido: a.lido_em };
  try { const eventos = await leGoogle(a.url), lido_em = new Date().toISOString(); ok(await sb.from("mundo_agendas").update({ eventos, lido_em }).eq("user_id", uid)); return { ligado: true, eventos, lido: lido_em }; }
  catch (e: any) { return { ligado: true, eventos: a.eventos || [], lido: a.lido_em, erro: e.message === "link" ? "link" : "google" }; }
}
// o caminho de volta: a agenda do app para o Google assinar
async function feed(c: string) {
  const id = ok(await sb.rpc("mundo_de_feed", { c })); if (!id) return new Response("nada aqui", { status: 404 });
  const eu = ok(await sb.from("mundo_membros").select("espaco").eq("user_id", id).maybeSingle());
  const P = ok(await sb.from("financas_dados").select("colecao,id,dados").eq("dono", id).in("colecao", ["agenda", "cuidados"]).limit(2000)), C = eu ? ok(await sb.from("mundo_dados").select("colecao,id,dados").eq("espaco", eu.espaco).eq("colecao", "agenda").limit(2000)) : [];
  const L = [...P, ...C].filter((x: any) => x.dados.d && !(x.colecao === "cuidados" && x.dados.f)).map((x: any) => ({ ...x.dados, r: x.colecao === "agenda" ? x.dados.r : "", id: `${x.colecao}-${x.id}` }));
  return new Response(fazIcs(L), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" } });
}
// QR Code da nota: só páginas oficiais, conferindo cada desvio do caminho
async function leNota(u: unknown) {
  let url = urlNota(u); if (!url) return { erro: "link" }; const ch = (url.match(/\d{44}/) || [""])[0], fim = AbortSignal.timeout(25000);
  try {
    for (let k = 0; k < 5; k++) {
      const r = await fetch(url!, { redirect: "manual", signal: fim, headers: { "accept": "text/html", "accept-language": "pt-BR" } });
      if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); url = urlNota(new URL(r.headers.get("location") || "", url!).href); if (!url) return { erro: "site" }; continue; }
      if (!r.ok) { await r.body?.cancel(); return { erro: "site" }; }
      const L: Uint8Array[] = []; let n = 0; for await (const p of r.body!) { n += p.length; if (n > 3e6) return { erro: "site" }; L.push(p); }
      const b = new Uint8Array(n); let j = 0; for (const p of L) { b.set(p, j); j += p.length; }
      const x = lerPagina(new TextDecoder(/8859-1|1252/i.test(r.headers.get("content-type") || "") ? "windows-1252" : "utf-8").decode(b)); return x.itens.length ? { ...x, ch } : { erro: "vazia" };
    }
  } catch (e: any) { console.error("nota", e?.name); }
  return { erro: "site" };
}
async function tique() {
  const a = agora(), ap = ok(await sb.from("mundo_aparelhos").select("user_id")), us = [...new Set(ap.map((x: any) => x.user_id))] as string[]; let n = 0;
  if (!us.length) return 0;
  const mem = ok(await sb.from("mundo_membros").select("user_id,espaco,entrou_em").order("entrou_em")), mes = a.d.slice(0, 7);
  for (const id of us) {
    const eu = mem.find((x: any) => x.user_id === id); if (!eu) continue;
    const [p, c] = await Promise.all([
      sb.from("financas_dados").select("colecao,id,dados").eq("dono", id).or(`colecao.in.(remedios,agenda,tarefas,cuidados,ciclo,habitos),and(colecao.eq.habfeitos,id.eq.${mes}),and(colecao.eq.tomados,id.gte.${mes.slice(0, 4)}-01),and(colecao.eq.config,id.eq.avisos)`).limit(1000),
      sb.from("mundo_dados").select("colecao,id,dados").eq("espaco", eu.espaco).or(`colecao.in.(agenda,tarefas,rotina,habitos),and(colecao.eq.habfeitos,id.eq.${mes}~${id}),and(colecao.eq.plano,id.gte.${new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)}),and(colecao.eq.feitos,id.like.${mes}*)`).limit(1000)]);
    const G = (r: any) => { const o: any = {}; for (const x of ok(r)) (o[x.colecao] = o[x.colecao] || {})[x.id] = x.dados; return o; };
    for (const v of avisos({ id, priv: G(p), com: G(c), membros: mem.filter((x: any) => x.espaco === eu.espaco) }, a)) {
      const r = await sb.from("mundo_enviados").insert({ chave: v.chave, user_id: id }); if (r.error) continue; // já avisado
      const l = await sb.from("mundo_recados").insert({ espaco: eu.espaco, para: id, tipo: "lembrete", m: String(v.titulo).slice(0, 200), x: String(v.corpo || "").slice(0, 400), u: v.url }); if (l.error) console.error(l.error);
      n += (await manda(id, { ...v, tag: v.chave.split("|").slice(1, 3).join("|") })).n;
    }
  }
  return n;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CO });
  try {
    const u = new URL(req.url), w = u.searchParams.get("w");
    // widget: link secreto, mostra só nome e carinha e troca só a própria
    if (w) {
      if (!/^[0-9a-f]{40}$/.test(w)) return J({ erro: "link" }, 404);
      const id = ok(await sb.rpc("mundo_de_vitrine", { c: w })); if (!id) return J({ erro: "link" }, 404);
      if (req.method === "POST") { const b = await req.json(), x = typeof b.x === "string" ? b.x.replace(/\s+/g, " ").trim().slice(0, 80) || HUMD[b.m] || "" : undefined; if (b.m === undefined ? !x : !HUM.includes(b.m)) return J({ erro: "humor" }, 400); const n = await humor(id, b.m, x); if (n?.avisa) { const p = avisaOutra(id, { tipo: "humor", texto: n.m, nota: n.x }).catch((e) => console.error(e)); (globalThis as any).EdgeRuntime?.waitUntil?.(p); } }
      const e = ok(await sb.from("mundo_membros").select("espaco").eq("user_id", id).single()).espaco;
      const [M, H] = [ok(await sb.from("mundo_membros").select("user_id,nome").eq("espaco", e)), ok(await sb.from("mundo_dados").select("id,dados").eq("espaco", e).eq("colecao", "humor"))];
      const f = (x: any) => { if (!x) return null; const h = H.find((y: any) => y.id === x.user_id)?.dados; return { nome: x.nome, m: h?.m || null, x: h?.x || null, em: h?.em || null }; };
      return J({ eu: f(M.find((x: any) => x.user_id === id)), ela: f(M.find((x: any) => x.user_id !== id)) });
    }
    // notificações de banco que o celular da pessoa encaminha: só guarda para o próprio perfil dela
    const nt = u.searchParams.get("n");
    if (nt) { if (!/^[0-9a-f]{40}$/.test(nt)) return J({ erro: "link" }, 404); if (req.method !== "POST") return J({ erro: "metodo" }, 405); const r = ok(await sb.rpc("mundo_receber_captura", { c: nt, t: (await req.text()).slice(0, 4000) })); return r === "codigo" ? J({ erro: "link" }, 404) : J({ ok: r }); }
    const c = u.searchParams.get("ics"); if (c && (req.method === "GET" || req.method === "HEAD")) return /^[0-9a-f]{40}$/.test(c) ? await feed(c) : new Response("nada aqui", { status: 404 });
    if (req.method !== "POST") return J({ erro: "metodo" }, 405);
    const b = await req.json();
    if (b.acao === "tique") {
      const s = ok(await sb.from("mundo_segredos").select("valor").eq("chave", "cron").single()).valor;
      if (req.headers.get("x-cron") !== s) return J({ erro: "acesso" }, 401);
      if (b.testa && b.ics) { const L = await leGoogle(urlBoa(b.ics)!); return J({ n: L.length, um: L[0] }); }
      if (b.testa) { await vapid(); return J({ agora: agora(), chave: chaves.publicKey.length }); }
      return J({ enviados: await tique() });
    }
    const tk = (req.headers.get("authorization") || "").replace(/^Bearer /, ""), { data: { user } } = await sb.auth.getUser(tk); if (!user) return J({ erro: "acesso" }, 401);
    const eu = ok(await sb.from("mundo_membros").select("espaco,nome").eq("user_id", user.id).maybeSingle()); if (!eu) return J({ erro: "acesso" }, 403);
    if (b.acao === "chave") return J({ chave: (await vapid()).publicKey });
    if (b.acao === "teste") return J(await manda(user.id, { titulo: "Avisos ligados", corpo: "Vou te lembrar por aqui", url: "#hoje" }));
    if (b.acao === "google") return J(await google(user.id, b));
    if (b.acao === "nota") return J(await leNota(b.url));
    if (b.acao === "avisar") return J(await avisaOutra(user.id, b));
    return J({ erro: "acao" }, 400);
  } catch (e) { console.error(e); return J({ erro: "falha" }, 500); }
});
