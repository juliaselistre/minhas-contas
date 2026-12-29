// Login e dados no Supabase. Os dados ficam na tabela financas_dados, uma linha por documento.
(function () {
  // storageKey próprio: todos os sites em juliaselistre.github.io dividem o mesmo navegador
  const sb = supabase.createClient(CONFIG.url, CONFIG.chave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'minhas-contas-sessao' } });
  const T = 'financas_dados'; let uid = null, dados = {}, lido = false; const ouvintes = [];
  const copia = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  const meta = { fromCache: false, hasPendingWrites: false };
  const foto = (id, v) => ({ id, exists: v !== undefined, data: () => copia(v), metadata: meta });
  const avisar = col => ouvintes.forEach(o => { if (lido && (!col || o.col === col)) o.f(); });
  // o que é das duas: uma linha por item, no espaço compartilhado
  let recados = [], recadosDe = null, recadosFim = false, fotos = {}, fotosEm = {}, comum = {}, membros = [], espaco = null, escrita = 0; const deCasa = [];
  const CR = 'id,de,para,tipo,m,x,u,aprox,em';
  async function carregarNosso() {
    const v = escrita, [m, d] = await Promise.all([sb.from('mundo_membros').select('user_id,espaco,nome,cor,entrou_em,foto_em').order('entrou_em'), sb.from('mundo_dados').select('colecao,id,dados').limit(5000)]);
    if (m.error) throw m.error; if (d.error) throw d.error; if (v !== escrita) return; // algo foi salvo no meio: a próxima busca pega tudo
    // a foto só é buscada quando muda
    let trocou = false; const quer = m.data.filter(x => x.foto_em && fotosEm[x.user_id] !== x.foto_em); for (const k in fotos) if (!m.data.some(x => x.user_id === k && x.foto_em)) { delete fotos[k]; delete fotosEm[k]; trocou = true; }
    if (quer.length) { const f = await sb.from('mundo_fotos').select('user_id,foto').in('user_id', quer.map(x => x.user_id)); if (!f.error) f.data.forEach(x => { fotos[x.user_id] = x.foto; fotosEm[x.user_id] = m.data.find(y => y.user_id === x.user_id).foto_em; trocou = true; }); }
    const eu = m.data.find(x => x.user_id === uid), n = {};
    // histórico: na primeira vez os últimos 200, depois só o que chegou
    const casa1 = eu ? eu.espaco : null; if (recadosDe !== casa1) { recados = []; recadosDe = casa1; recadosFim = false; }
    if (casa1) { const topo = recados.length ? recados[0].id : 0, q = await sb.from('mundo_recados').select(CR).gt('id', topo).order('id', { ascending: false }).limit(200); if (!q.error && q.data.length) { if (!topo) recadosFim = q.data.length < 200; const ja = new Set(recados.map(x => x.id)); recados = [...q.data.filter(x => !ja.has(x.id)), ...recados]; trocou = true; } else if (!q.error && !topo) recadosFim = true; } d.data.forEach(r => (n[r.colecao] = n[r.colecao] || {})[r.id] = r.dados);
    const mudou = trocou || JSON.stringify([m.data, n]) !== JSON.stringify([membros, comum]); membros = m.data; espaco = eu ? eu.espaco : null; comum = n; if (mudou && lido) deCasa.forEach(f => f());
  }
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const fala = async corpo => { const { data } = await sb.auth.getSession(), r = await fetch(CONFIG.url + '/functions/v1/nosso-mundo', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(corpo) }); if (!r.ok) throw Error('servidor'); return r.json(); };
  const nosso = {
    eu: () => uid, membros: () => copia(membros), itens: col => copia(comum[col] || {}), aoMudar(f) { deCasa.push(f); if (lido) f(); },
    async gravar(col, id, v) { escrita++; try { ok(v ? await sb.from('mundo_dados').upsert({ espaco, colecao: col, id, dados: v, atualizado_em: new Date().toISOString() }, { onConflict: 'espaco,colecao,id' }) : await sb.from('mundo_dados').delete().eq('espaco', espaco).eq('colecao', col).eq('id', id)); const c = comum[col] = comum[col] || {}; if (v) c[id] = copia(v); else delete c[id]; } finally { escrita++; } },
    async perfil(nome, cor) { ok(await sb.from('mundo_membros').update({ nome, cor }).eq('user_id', uid)); await carregarNosso(); },
    recados: () => recados, recadosFim: () => recadosFim,
    async maisRecados() { if (!recados.length) return; const L = ok(await sb.from('mundo_recados').select(CR).lt('id', recados[recados.length - 1].id).order('id', { ascending: false }).limit(200)); recadosFim = L.length < 200; const ja = new Set(recados.map(x => x.id)); recados = [...recados, ...L.filter(x => !ja.has(x.id))]; },
    async tiraAviso(t) { try { const d = new Date(); d.setHours(0, 0, 0, 0); await sb.from('mundo_recados').delete().eq('tipo', 'casa').eq('de', uid).eq('x', String(t).slice(0, 140)).gte('em', d.toISOString()); recados = recados.filter(x => !(x.tipo === 'casa' && x.de === uid && x.x === String(t).slice(0, 140) && new Date(x.em) >= d)); } catch {} },
    async apagaRecado(id) { ok(await sb.from('mundo_recados').delete().eq('id', id)); recados = recados.filter(x => x.id !== id); },
    google: c => fala({ acao: 'google', ...c }),
    async feedAgenda() { return CONFIG.url + '/functions/v1/nosso-mundo?ics=' + ok(await sb.rpc('mundo_feed_agenda')); },
    async capturas() { return ok(await sb.from('mundo_capturas').select('id,texto,em').order('id').limit(1000)); },
    async apagaCapturas(ids) { ok(await sb.from('mundo_capturas').delete().in('id', ids)); },
    async estadoCaptura() { return ok(await sb.rpc('mundo_estado_captura')); },
    async conectaCaptura() { return CONFIG.url + '/functions/v1/nosso-mundo?n=' + ok(await sb.rpc('mundo_conectar_captura')); },
    async paraCaptura() { ok(await sb.rpc('mundo_parar_captura')); },
    async conectaWidget() { return ok(await sb.rpc('mundo_conectar_widget')); },
    foto: u => fotos[u] || '',
    async mudaFoto(f) { ok(await sb.rpc('mundo_foto', { f })); await carregarNosso(); },
    async convidar() { const c = ok(await sb.rpc('mundo_convidar')); return { codigo: c.slice(0, 5) + '-' + c.slice(5), link: location.origin + location.pathname + '#convite-' + c }; },
    // recados para a outra pessoa: se falhar, nada trava
    lerQr(url) { return fala({ acao: 'nota', url }); },
    mandar(tipo, texto, nota) { if (membros.length > 1) fala({ acao: 'avisar', tipo, texto, nota }).catch(() => {}); },
    avisos: {
      async estado() { if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return 'sem'; if (Notification.permission === 'denied') return 'bloqueado'; const r = await navigator.serviceWorker.getRegistration(), a = r && await r.pushManager.getSubscription(); return a && Notification.permission === 'granted' ? 'ligado' : 'desligado'; },
      // um pedido por vez: dois ao mesmo tempo geram uma inscrição que não vale
      ligar() { return this.indo = this.indo || this.inscreve().finally(() => { this.indo = null; }); },
      // com a permissão dada, confere se este aparelho continua inscrito e refaz a inscrição se ela venceu
      async garantir() {
        if (await this.estado() === 'sem' || Notification.permission !== 'granted' || this.desligou()) return false;
        const r = await navigator.serviceWorker.getRegistration(), a = r && await r.pushManager.getSubscription();
        if (a && ok(await sb.rpc('mundo_aparelho_vivo', { e: a.endpoint }))) return true;
        if (a) await a.unsubscribe(); await this.ligar(); return true;
      },
      desligou() { try { return !!localStorage.getItem('mundo-sem-avisos'); } catch { return false; } }, marca(x) { try { x ? localStorage.setItem('mundo-sem-avisos', '1') : localStorage.removeItem('mundo-sem-avisos'); } catch {} },
      async inscreve() { if (!('PushManager' in window && 'Notification' in window)) throw Error('sem'); if (await Notification.requestPermission() !== 'granted') throw Error('negado'); const { chave } = await fala({ acao: 'chave' }), r = await navigator.serviceWorker.ready, b = atob(chave.replace(/-/g, '+').replace(/_/g, '/')), k = Uint8Array.from(b, c => c.charCodeAt(0)); let a = await r.pushManager.getSubscription(); if (!a) a = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); const j = a.toJSON(); ok(await sb.rpc('mundo_registrar_aparelho', { e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth })); },
      async desligar() { const r = await navigator.serviceWorker.getRegistration(), a = r && await r.pushManager.getSubscription(); if (a) { ok(await sb.rpc('mundo_tirar_aparelho', { e: a.endpoint })); await a.unsubscribe(); } },
      teste: () => fala({ acao: 'teste' }),
    },
    async separar() { ok(await sb.rpc('mundo_separar')); await carregarNosso(); }, atualizar: carregarNosso,
  };
  async function carregar() {
    const { data, error } = await sb.from(T).select('colecao,id,dados').limit(5000); if (error) throw error;
    const n = {}; data.forEach(r => (n[r.colecao] = n[r.colecao] || {})[r.id] = r.dados); dados = n; lido = true; avisar();
  }
  const db = {
    doc(p) { const [col, id] = p.split('/'); return {
      async set(v) { const { error } = await sb.from(T).upsert({ dono: uid, colecao: col, id, dados: v, atualizado_em: new Date().toISOString() }, { onConflict: 'dono,colecao,id' }); if (error) throw error; (dados[col] = dados[col] || {})[id] = copia(v); avisar(col); },
      async delete() { const { error } = await sb.from(T).delete().eq('dono', uid).eq('colecao', col).eq('id', id); if (error) throw error; if (dados[col]) delete dados[col][id]; avisar(col); },
      onSnapshot(f, erro) { const o = { col, erro, f: () => f(foto(id, (dados[col] || {})[id])) }; ouvintes.push(o); if (lido) o.f(); } }; },
    collection(col) { return { onSnapshot(f, erro) { const o = { col, erro, f: () => { const d = Object.entries(dados[col] || {}).map(([id, v]) => foto(id, v)); f({ docs: d, size: d.length, empty: !d.length, metadata: meta }); } }; ouvintes.push(o); if (lido) o.f(); } }; },
  };
  let ultimo = 0; const atualizar = () => { if (uid && document.visibilityState === 'visible' && Date.now() - ultimo > 15000) { ultimo = Date.now(); carregar().catch(() => {}); carregarNosso().catch(() => {}); } };
  document.addEventListener('visibilitychange', atualizar); addEventListener('online', atualizar);
  setInterval(() => { if (uid && espaco && document.visibilityState === 'visible') carregarNosso().catch(() => {}); }, 20000);

  const $ = s => document.querySelector(s), ERR = { invalid_credentials: 'E-mail ou senha errados.', email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos e tente de novo.', user_already_exists: 'Este e-mail já tem acesso. Toque em Entrar.', weak_password: 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.', over_email_send_rate_limit: 'Muitos e-mails em pouco tempo. Espere uns minutos.', signup_disabled: 'A criação de contas está desligada no Supabase.', same_password: 'A nova senha precisa ser diferente da atual.' };
  const txt = e => ERR[e.code] || (/fetch|network/i.test(e.message || '') ? 'Sem internet. Tente de novo.' : 'Não deu certo. Tente de novo.');
  const casca = (t, c) => { document.body.classList.add('fora'); $('#app').innerHTML = `<div class="entrada"><section class="hero"><img src="icones/favicon.svg" alt="" width="72" height="72" style="display:block;margin-bottom:16px"><h1 style="font-size:30px">${t}</h1></section><section class="card">${c}</section></div>`; };
  const campo = (id, r, tipo, ac, x = '') => `<label>${r}<input id="${id}" type="${tipo}" autocomplete="${ac}" required ${x}></label>`;
  // o convite chega no link; fica guardado até a pessoa criar o acesso e confirmar o e-mail
  const CV = 'mundo-convite', guardaCv = c => { try { c ? localStorage.setItem(CV, c) : localStorage.removeItem(CV); } catch {} }, lerCv = () => { try { return localStorage.getItem(CV) || ''; } catch { return ''; } };
  const doLink = (location.hash.match(/^#convite-([A-Za-z0-9]{10})$/) || [])[1]; if (doLink) { guardaCv(doLink); history.replaceState(null, '', location.pathname); }
  const ERRC = { convite_invalido: 'Este convite não vale mais. Peça um novo.', espaco_completo: 'Este espaço já tem duas pessoas.', ja_participa: 'Você já participa de um espaço.' };
  // devolve só depois que a pessoa entrou e foi liberada
  function entrar() { return new Promise(abre => {
    let modo = doLink ? 'criar' : 'entrar', recuperando = /type=recovery/.test(location.hash + location.search);
    const tela = (msg = '', bom) => {
      const M = { entrar: ['Nosso Mundo', 'Entrar', 'current-password'], criar: [lerCv() ? 'Seu convite chegou' : 'Criar meu acesso', 'Criar acesso', 'new-password'], esqueci: ['Esqueci a senha', 'Enviar link', ''], nova: ['Escolha a nova senha', 'Salvar senha', 'new-password'] }[modo];
      if (modo === 'link') return colar();
      casca(M[0], `<form id="fl">${modo === 'criar' && lerCv() ? '<p class="mut">Crie seu acesso. O que é seu fica só com você, e vocês dividem apenas as telas da casa.</p>' : ''}${modo !== 'nova' ? campo('l-email', 'E-mail', 'email', 'username', 'inputmode="email"') : ''}${modo !== 'esqueci' ? campo('l-senha', modo === 'entrar' ? 'Senha' : 'Senha, com pelo menos 8 caracteres', 'password', M[2], modo === 'entrar' ? '' : 'minlength="8"') : ''}<p id="l-msg" role="alert" style="color:${bom ? 'var(--verde)' : 'var(--sai)'}"></p><button class="forte">${M[1]}</button></form><div class="acoes" style="margin-top:10px">${modo === 'entrar' ? '<button class="limpo" data-m="criar">Primeiro acesso</button><button class="limpo" data-m="esqueci">Esqueci a senha</button><button class="limpo" data-m="link">Tenho o link do e-mail</button>' : modo === 'nova' ? '' : '<button class="limpo" data-m="entrar">Voltar</button>'}</div>`);
      $('#l-msg').textContent = msg; document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { modo = b.dataset.m; tela(); });
      $('#fl').onsubmit = async e => { e.preventDefault(); const b = $('#fl button'); b.disabled = true; const email = $('#l-email')?.value.trim(), password = $('#l-senha')?.value, volta = location.origin + location.pathname;
        try { let r;
          if (modo === 'entrar') { r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw r.error; return pronto(r.data.session); }
          if (modo === 'criar') { r = await sb.auth.signUp({ email, password, options: { emailRedirectTo: volta } }); if (r.error) throw r.error; if (r.data.session) return pronto(r.data.session); modo = 'entrar'; if (r.data.user && r.data.user.identities && !r.data.user.identities.length) { tela('Este e-mail já tem acesso, talvez de outro app nosso. Entre com a senha que você já usava ou toque em Esqueci a senha.'); $('#l-email').value = email; return; } return tela('Acesso criado. Abra o e-mail que chegou, confirme e depois entre aqui.', true); }
          if (modo === 'esqueci') { r = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta }); if (r.error) throw r.error; modo = 'link'; return tela(); }
          r = await sb.auth.updateUser({ password }); if (r.error) throw r.error; recuperando = false; return pronto((await sb.auth.getSession()).data.session);
        } catch (e) { $('#l-msg').textContent = txt(e); $('#l-msg').style.color = 'var(--sai)'; b.disabled = false; } };
    };
    // aceita o link do e-mail colado aqui, para funcionar mesmo quando ele não abre este app
    async function usaLink(t) {
      let u; try { u = new URL(t.trim()); } catch { return null; }
      const h = new URLSearchParams(u.hash.slice(1)), q = u.searchParams, at = h.get('access_token'), rt = h.get('refresh_token');
      if (at && rt) return sb.auth.setSession({ access_token: at, refresh_token: rt });
      const token_hash = q.get('token') || q.get('token_hash'); if (u.origin !== new URL(CONFIG.url).origin || !token_hash) return null;
      return sb.auth.verifyOtp({ token_hash, type: 'recovery' });
    }
    function colar() {
      casca('Veja seu e-mail', `<form id="fk"><p>Mandamos um link para trocar a senha. Pode levar alguns minutos, olhe também no spam.</p><ol style="padding-left:20px;display:grid;gap:6px;margin:12px 0"><li>No e-mail, segure o dedo no link e escolha <strong>Copiar</strong>.</li><li>Volte aqui e cole.</li></ol><label>Link do e-mail<input id="k-l" autocomplete="off" autocapitalize="off" required placeholder="https://"></label><p id="l-msg" role="alert" style="color:var(--sai)"></p><button class="forte">Continuar</button></form><p class="mut" style="margin-top:12px;font-size:13px">Já tocou no link e abriu uma página com erro? Copie o endereço dela e cole aqui.</p><div class="acoes" style="margin-top:10px"><button class="limpo" id="k-v">Voltar</button></div>`);
      $('#k-v').onclick = () => { modo = 'entrar'; tela(); };
      $('#fk').onsubmit = async e => { e.preventDefault(); const b = $('#fk button'), erro = m => { $('#l-msg').textContent = m; b.disabled = false; }; b.disabled = true;
        try { const r = await usaLink($('#k-l').value); if (!r) return erro('Este não parece ser o link do e-mail. Copie de novo.'); if (r.error) return erro(/fetch|network/i.test(r.error.message || '') ? 'Sem internet. Tente de novo.' : 'Este link já foi usado ou venceu. Volte e peça outro.'); recuperando = true; modo = 'nova'; tela(); } catch { erro('Não deu certo. Tente de novo.'); } };
    }
    async function pronto(s) { if (!s) return tela(); uid = s.user.id;
      try { const { data, error } = await sb.from('financas_donos').select('user_id'); if (error) throw error;
        if (!data.length) { casca('Quase lá', `<form id="fc"><p>Você entrou com <strong id="l-quem"></strong>. Falta só o convite.</p><label>Como quer ser chamada<input id="c-nome" maxlength="40" autocomplete="given-name" required></label><label>Código do convite<input id="c-cod" autocapitalize="characters" autocomplete="off" required placeholder="ABCDE-FGHJK"></label><p id="l-msg" role="alert" style="color:var(--sai)"></p><button class="forte">Entrar no Nosso Mundo</button></form><div class="acoes" style="margin-top:10px"><button class="limpo" id="l-sair">Usar outro e-mail</button></div>`);
          $('#l-quem').textContent = s.user.email; $('#c-cod').value = lerCv(); $('#l-sair').onclick = sair;
          $('#fc').onsubmit = async e => { e.preventDefault(); const b = $('#fc button'); b.disabled = true; try { ok(await sb.rpc('mundo_aceitar', { codigo_convite: $('#c-cod').value, meu_nome: $('#c-nome').value.trim() })); guardaCv(''); pronto(s); } catch (x) { $('#l-msg').textContent = ERRC[x.message] || txt(x); b.disabled = false; } }; return; }
        guardaCv(''); await carregarNosso(); await carregar(); ultimo = Date.now(); document.body.classList.remove('fora'); history.replaceState(null, '', location.pathname + (/^#[a-z]+$/.test(location.hash) ? location.hash : '')); $('#app').innerHTML = '<section class="hero"><h1>Nosso Mundo</h1><p id="espera">Abrindo…</p></section>'; abre(db);
      } catch (e) { casca('Sem conexão', '<p>Não consegui buscar seus dados. Confira a internet.</p><p style="margin-top:14px"><button class="forte" id="l-de-novo">Tentar de novo</button></p>'); $('#l-de-novo').onclick = () => pronto(s); } }
    sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; modo = 'nova'; setTimeout(tela); } else if (ev === 'SIGNED_OUT' && uid) location.reload(); });
    sb.auth.getSession().then(({ data }) => { if (recuperando && data.session) { modo = 'nova'; tela(); } else pronto(data.session); });
  }); }
  async function sair() { await nosso.avisos.desligar().catch(() => {}); await sb.auth.signOut({ scope: 'local' }); location.reload(); }
  window.Nuvem = { nosso, entrar, sair, recarregar: carregar, email: async () => (await sb.auth.getSession()).data.session?.user.email || '', async novaSenha(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw { msg: txt(error) }; } };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
