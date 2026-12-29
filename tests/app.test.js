// Carrega o app real com navegador e Firebase simulados em memória.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '../assets/js', f), 'utf8');

function boot(initial = {}, { deny = () => false, ok = () => true } = {}) {
  const confirms = [];
  const data = structuredClone(initial), reads = [], listeners = [], nodes = {};
  const parts = p => p.split('/').filter(Boolean);
  const get = p => parts(p).reduce((o, k) => o?.[k], data) ?? null;
  const put = (p, v) => {
    const ks = parts(p), last = ks.pop();
    const o = ks.reduce((o, k) => (o[k] ??= {}), data);
    if (v === null) delete o[last]; else o[last] = structuredClone(v);
  };
  const check = p => { if (deny(p)) throw new Error('PERMISSION_DENIED'); };
  const snap = p => ({ val: () => structuredClone(get(p)) });
  const ref = (p = '') => ({
    once: async () => { reads.push(p); check(p); return snap(p); },
    set: async v => { check(p); put(p, v); },
    remove: async () => { check(p); put(p, null); },
    update: async u => { const at = k => p ? p + '/' + k : k; Object.keys(u).forEach(k => check(at(k))); Object.entries(u).forEach(([k, v]) => put(at(k), v)); },
    transaction: async f => { check(p); const v = f(structuredClone(get(p))); if (v !== undefined) put(p, v); return { snapshot:snap(p) }; },
    push: async v => { check(p); put(p + '/k' + Math.random(), v); },
    on: (_, cb, err) => { reads.push(p); if (deny(p)) return err?.(new Error('PERMISSION_DENIED')); listeners.push([p, cb]); cb(snap(p)); },
    off() {}
  });
  const el = () => ({ classList:{ toggle(){}, add(){}, remove(){} }, style:{}, addEventListener(){}, remove(){}, setAttribute(){}, querySelector:() => null, innerHTML:'', textContent:'', src:'' });
  let authCb;
  const ctx = { console:{ ...console, error(){} }, structuredClone, crypto:globalThis.crypto, Uint8Array, confirm:m => { confirms.push(m); return ok(m); }, setTimeout:f => { queueMicrotask(f); return 0; }, clearTimeout(){}, setInterval:() => 0, clearInterval(){},
    requestAnimationFrame(){}, addEventListener(){}, navigator:{},
    document:{ getElementById:i => (nodes[i] ??= el()), querySelector:el, querySelectorAll:() => [], createElement:el, body:el() },
    firebase:{ initializeApp(){}, database:() => ({ ref }), auth:() => ({ onAuthStateChanged:f => { authCb = f; } }) },
    APP_CONFIG:{ firebase:{ apiKey:'x' }, emailjs:{ publicKey:'SUA_PUBLIC_KEY' } } };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['ocupacao.js', 'numeracao.js', 'sala-tela.js', 'alunos.js', 'alunos-tela.js', 'vendas.js', 'vendas-tela.js', 'portaria.js', 'portaria-tela.js', 'whatsapp.js', 'whatsapp-tela.js'].forEach(f => vm.runInContext(read(f), ctx));
  vm.runInContext(read('app.js').split('/* ---------- PWA')[0], ctx);
  const run = s => vm.runInContext(s, ctx);
  return { data, confirms, reads, nodes, run, get, login: () => authCb({ email:'equipe@x' }), logout: () => authCb(null) };
}
const config = { _globalUnavailableMigrated:true, shows:[{ id:'w', name:'Wicked', sessions:[{ id:'s1', date:'2030-01-01', time:'20:00' }] }] };
const maria = { status:'vendido', nome:'Maria', telefone:'999', email:'m@x.com', obs:'' };
const wait = () => new Promise(r => setImmediate(r));

test('site público não lê seats nem mostra o comprador', async () => {
  const a = boot({ config, seats:{ s1:{ B5:maria } }, ocupacao:{ _atualizadoEm:1, s1:{ B5:{ status:'vendido' } } } });
  await a.run('loadConfig()'); await a.run('renderPublico()');
  assert.ok(!a.reads.some(p => p.startsWith('seats')));
  assert.match(a.nodes.mapArea.innerHTML, /class="seat vendido readonly" data-seat="B5"/);
  assert.doesNotMatch(a.nodes.mapArea.innerHTML, /Maria/);
  assert.match(a.nodes.sessionOverviewArea.innerHTML, /1 ocupados de/);
});
test('sem cópia pública mostra aviso, não cadeiras livres', async () => {
  const a = boot({ config });
  await a.run('loadConfig()'); await a.run('renderPublico()');
  assert.match(a.nodes.mapArea.innerHTML, /em atualização/);
  assert.doesNotMatch(a.nodes.mapArea.innerHTML, /data-seat/);
});
test('leitura recusada mostra aviso', async () => {
  const a = boot({ config }, { deny:p => p.startsWith('ocupacao') });
  await a.run('loadConfig()'); await a.run('renderPublico()');
  assert.match(a.nodes.mapArea.innerHTML, /em atualização/);
});
test('login cria e corrige a cópia pública', async () => {
  const a = boot({ config, seats:{ s1:{ B5:maria } }, ocupacao:{ s1:{ C1:{ status:'vendido' } } } });
  await a.run('loadConfig()'); a.login(); await wait(); await wait();
  assert.deepEqual(a.get('ocupacao/s1'), { B5:{ status:'vendido' } });
  assert.ok(a.get('ocupacao/_atualizadoEm'));
  assert.deepEqual(a.get('seats/s1/B5'), maria);
});
test('vender e liberar atualiza as duas cópias', async () => {
  const a = boot({ config });
  await a.run('loadConfig()');
  assert.equal(await a.run(`saveSeat('s1','A1',${JSON.stringify(maria)})`), true);
  assert.deepEqual(a.get('ocupacao/s1/A1'), { status:'vendido' });
  assert.equal(await a.run(`saveSeat('s1','A1',null)`), true);
  assert.equal(a.get('ocupacao/s1/A1'), null);
  assert.equal(a.get('seats/s1/A1'), null);
});
test('gravação recusada devolve false e não grava pela metade', async () => {
  const a = boot({ config }, { deny:p => p.startsWith('ocupacao') });
  await a.run('loadConfig()');
  assert.equal(await a.run(`saveSeat('s1','A1',${JSON.stringify(maria)})`), false);
  assert.equal(a.get('seats/s1/A1'), null);
});
test('Frozen: marcar cadeira como aluno sem querer não muda nenhum outro número', async () => {
  const a = boot({ config });
  await a.run('loadConfig()'); await a.run('travarNumeracao()'); a.run('renderSala = () => {}');
  const antes = a.run(`JSON.stringify(ROOM_LAYOUT.map(f => seatDisplayLabel(f.row + 5)))`);
  await a.run(`gravarCadeiras('s1', { A3:{ status:'aluno', nome:'' } }, { A3:null })`);
  await a.run(`mudarCadeiraDaSala('A4', 'aluno')`); await a.run(`mudarCadeiraDaSala('B1', 'indisponivel')`);
  assert.equal(a.run(`JSON.stringify(ROOM_LAYOUT.map(f => seatDisplayLabel(f.row + 5)))`), antes);
  assert.equal(a.run(`effectiveSeatStatus({}, 'A4')`), 'aluno');
  await a.run(`mudarCadeiraDaSala('A4', 'livre')`);
  assert.equal(a.run(`seatDisplayLabel('A4')`), 'A4');
  assert.equal(a.get('config/sala/A4'), null);
});
test('cadeira de aluno liberada ganha o próximo número', async () => {
  const a = boot({ config });
  await a.run('loadConfig()'); await a.run('travarNumeracao()');
  assert.equal(a.get('config/numeracao/ultimo'), 240);
  assert.equal(await a.run(`gravarCadeiras('s1', { A18:{ status:'livre', nome:'' } }, { A18:null })`), true);
  assert.equal(a.run(`seatDisplayLabel('A18')`), 'A241');
});
test('primeira venda pede para travar; recusar não vende', async () => {
  const venda = `gravarCadeiras('s1', { A1:${JSON.stringify(maria)} }, { A1:null })`;
  const nao = boot({ config }, { ok:() => false });
  await nao.run('loadConfig()');
  assert.equal(await nao.run(venda), false); assert.equal(nao.get('seats/s1/A1'), null); assert.equal(nao.get('config/numeracao'), null);
  const sim = boot({ config });
  await sim.run('loadConfig()');
  assert.equal(await sim.run(venda), true); assert.equal(sim.get('config/numeracao/ultimo'), 240);
  assert.match(sim.get('seats/s1/A1').codigo, /^[A-Z2-9]{8}$/); assert.deepEqual(sim.get('ocupacao/s1/A1'), { status:'vendido' });
});
test('aba antiga salvando preço não apaga a numeração; configuração não lida não é gravada', async () => {
  const a = boot({ config });
  await a.run('loadConfig()');
  a.data.config.numeracao = { mapa:{ A1:1 }, ultimo:1 };
  await a.run(`CONFIG.prices = { A1:50 }; saveConfig()`);
  assert.equal(a.get('config/numeracao/ultimo'), 1); assert.equal(a.get('config/prices/A1'), 50);
  const b = boot({ config }, { deny:p => p === 'config' });
  await b.run('loadConfig()'); await b.run('saveConfig()');
  assert.equal(b.get('config/shows/0/name'), 'Wicked');
});
test('portaria: entra a família, recusa o resto e grava só o check-in', async () => {
  const f = { ...maria, codigo:'K7QM2XPD' };
  const a = boot({ config, seats:{ s1:{ B5:f, B6:{ ...maria, codigo:'AAAA2222' }, C1:{ status:'vendido', nome:'Zé' } } }, ocupacao:{ s1:{} } });
  await a.run('loadConfig()'); a.login(); a.run(`currentTab = 'checkin'; renderCheckin()`);
  a.run(`tela = []; ptResultado = (tom, titulo) => { tela.push(tom + ': ' + titulo); }; mostradas = []; mostrarFamilia = r => mostradas.push(r)`);
  a.run(`portariaLer('STUDIOA|s1-B5')`); a.run(`portariaLer('https://x')`); a.run(`portariaLer('STUDIOA|s1-C9-K7QM2XPD')`);
  assert.equal(a.run('JSON.stringify(tela)'), JSON.stringify(['ruim: Ingresso não vale mais', 'ruim: Não é ingresso', 'ruim: Ingresso não vendido']));
  a.run(`portariaLer('k7qm-2xpd', true)`);
  assert.equal(a.run('JSON.stringify(mostradas[0].faltam)'), '["B5","B6"]');
  a.run(`ptEntrar(['B5','B6'])`); await wait();
  assert.equal(a.get('seats/s1/B6/checkin'), true); assert.equal(a.get('seats/s1/B6/codigo'), 'AAAA2222'); assert.equal(a.get('seats/s1/C1/checkin'), null);
  a.run(`tela = []; ptEntrar(['B5'])`);
  assert.equal(a.run('tela[0]'), 'atencao: Já tinha entrado');
  assert.equal(a.run(`qrTexto('s1','B5')`), 'STUDIOA|s1-B5-K7QM2XPD');
});
test('site público não contamina os dados da equipe; sair limpa a memória', async () => {
  const a = boot({ config, seats:{ s1:{ B5:maria } }, ocupacao:{ _atualizadoEm:1, s1:{ B5:{ status:'vendido' } } } });
  await a.run('loadConfig()'); a.login(); await wait(); await a.run('renderPublico()');
  await a.run('loadAllSeatsForSearch()');
  assert.equal(a.run('SEATS_CACHE.s1.B5.nome'), 'Maria');
  a.logout();
  assert.equal(a.run('JSON.stringify(SEATS_CACHE)'), '{}');
});
test('toda gravação de cadeira passa por writeSeat', () => {
  assert.doesNotMatch(read('app.js'), /db\.ref\('seats\/'[^\n]*\)\.(set|remove|update)\(/);
});
