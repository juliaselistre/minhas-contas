// Login e dados no Supabase. Os dados ficam na tabela financas_dados, uma linha por documento.
(function () {
  // storageKey próprio: todos os sites em juliaselistre.github.io dividem o mesmo navegador
  const sb = supabase.createClient(CONFIG.url, CONFIG.chave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'minhas-contas-sessao' } });
  const T = 'financas_dados'; let uid = null, dados = {}, lido = false; const ouvintes = [];
  const copia = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  const meta = { fromCache: false, hasPendingWrites: false };
  const foto = (id, v) => ({ id, exists: v !== undefined, data: () => copia(v), metadata: meta });
  const avisar = col => ouvintes.forEach(o => { if (lido && (!col || o.col === col)) o.f(); });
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
  let ultimo = 0; const atualizar = () => { if (uid && document.visibilityState === 'visible' && Date.now() - ultimo > 15000) { ultimo = Date.now(); carregar().catch(() => {}); } };
  document.addEventListener('visibilitychange', atualizar); addEventListener('online', atualizar);

  const $ = s => document.querySelector(s), ERR = { invalid_credentials: 'E-mail ou senha errados.', email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos e tente de novo.', user_already_exists: 'Este e-mail já tem acesso. Toque em Entrar.', weak_password: 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.', over_email_send_rate_limit: 'Muitos e-mails em pouco tempo. Espere uns minutos.', signup_disabled: 'A criação de contas está desligada no Supabase.', same_password: 'A nova senha precisa ser diferente da atual.' };
  const txt = e => ERR[e.code] || (/fetch|network/i.test(e.message || '') ? 'Sem internet. Tente de novo.' : 'Não deu certo. Tente de novo.');
  const casca = (t, c) => { document.body.classList.add('fora'); $('#app').innerHTML = `<div class="entrada"><section class="hero"><svg class="i" style="width:36px;height:36px;margin-bottom:14px" viewBox="0 0 24 24"><path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2h11M16 13.5h.01"/></svg><h1 style="font-size:30px">${t}</h1></section><section class="card">${c}</section></div>`; };
  const campo = (id, r, tipo, ac, x = '') => `<label>${r}<input id="${id}" type="${tipo}" autocomplete="${ac}" required ${x}></label>`;
  // devolve só depois que a pessoa entrou e foi liberada
  function entrar() { return new Promise(ok => {
    let modo = 'entrar', recuperando = /type=recovery/.test(location.hash + location.search);
    const tela = (msg = '', bom) => {
      const M = { entrar: ['Minhas contas', 'Entrar', 'current-password'], criar: ['Criar meu acesso', 'Criar acesso', 'new-password'], esqueci: ['Esqueci a senha', 'Enviar link', ''], nova: ['Escolha a nova senha', 'Salvar senha', 'new-password'] }[modo];
      casca(M[0], `<form id="fl">${modo !== 'nova' ? campo('l-email', 'E-mail', 'email', 'username', 'inputmode="email"') : ''}${modo !== 'esqueci' ? campo('l-senha', modo === 'entrar' ? 'Senha' : 'Senha, com pelo menos 8 caracteres', 'password', M[2], modo === 'entrar' ? '' : 'minlength="8"') : ''}<p id="l-msg" role="alert" style="color:${bom ? 'var(--verde)' : 'var(--sai)'}"></p><button class="forte">${M[1]}</button></form><div class="acoes" style="margin-top:10px">${modo === 'entrar' ? '<button class="limpo" data-m="criar">Primeiro acesso</button><button class="limpo" data-m="esqueci">Esqueci a senha</button>' : modo === 'nova' ? '' : '<button class="limpo" data-m="entrar">Voltar</button>'}</div>`);
      $('#l-msg').textContent = msg; document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { modo = b.dataset.m; tela(); });
      $('#fl').onsubmit = async e => { e.preventDefault(); const b = $('#fl button'); b.disabled = true; const email = $('#l-email')?.value.trim(), password = $('#l-senha')?.value, volta = location.origin + location.pathname;
        try { let r;
          if (modo === 'entrar') { r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw r.error; return pronto(r.data.session); }
          if (modo === 'criar') { r = await sb.auth.signUp({ email, password, options: { emailRedirectTo: volta } }); if (r.error) throw r.error; if (r.data.session) return pronto(r.data.session); modo = 'entrar'; return tela('Acesso criado. Abra o e-mail que chegou, confirme e depois entre aqui.', true); }
          if (modo === 'esqueci') { r = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta }); if (r.error) throw r.error; modo = 'entrar'; return tela('Se este e-mail tiver acesso, o link chega em alguns minutos.', true); }
          r = await sb.auth.updateUser({ password }); if (r.error) throw r.error; recuperando = false; return pronto((await sb.auth.getSession()).data.session);
        } catch (e) { $('#l-msg').textContent = txt(e); $('#l-msg').style.color = 'var(--sai)'; b.disabled = false; } };
    };
    async function pronto(s) { if (!s) return tela(); uid = s.user.id;
      try { const { data, error } = await sb.from('financas_donos').select('user_id'); if (error) throw error;
        if (!data.length) { casca('Falta liberar', `<p>Seu acesso foi criado com o e-mail <strong id="l-quem"></strong>, mas ainda não foi liberado para ver os dados.</p><div class="acoes" style="margin-top:14px"><button id="l-sair">Sair</button><button class="forte" id="l-de-novo">Já liberei</button></div>`); $('#l-quem').textContent = s.user.email; $('#l-sair').onclick = sair; $('#l-de-novo').onclick = () => pronto(s); return; }
        await carregar(); ultimo = Date.now(); document.body.classList.remove('fora'); history.replaceState(null, '', location.pathname + (/^#[a-z]+$/.test(location.hash) ? location.hash : '')); $('#app').innerHTML = '<section class="hero"><h1>Minhas contas</h1><p id="espera">Abrindo…</p></section>'; ok(db);
      } catch (e) { casca('Sem conexão', '<p>Não consegui buscar seus dados. Confira a internet.</p><p style="margin-top:14px"><button class="forte" id="l-de-novo">Tentar de novo</button></p>'); $('#l-de-novo').onclick = () => pronto(s); } }
    sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; modo = 'nova'; setTimeout(tela); } else if (ev === 'SIGNED_OUT' && uid) location.reload(); });
    sb.auth.getSession().then(({ data }) => { if (recuperando && data.session) { modo = 'nova'; tela(); } else pronto(data.session); });
  }); }
  async function sair() { await sb.auth.signOut({ scope: 'local' }); location.reload(); }
  window.Nuvem = { entrar, sair, email: async () => (await sb.auth.getSession()).data.session?.user.email || '', async novaSenha(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw { msg: txt(error) }; } };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
