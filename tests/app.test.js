// Carrega o app real com navegador e Firebase simulados em memória.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '../assets/js', f), 'utf8');

function boot(initial = {}, { deny = () => false } = {}) {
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
    update: async u => { Object.keys(u).forEach(check); Object.entries(u).forEach(([k, v]) => put(k, v)); },
    push: async v => { check(p); put(p + '/k' + Math.random(), v); },
    on: (_, cb, err) => { reads.push(p); if (deny(p)) return err?.(new Error('PERMISSION_DENIED')); listeners.push([p, cb]); cb(snap(p)); },
    off() {}
  });
  const el = () => ({ classList:{ toggle(){}, add(){}, remove(){} }, style:{}, addEventListener(){}, querySelector:() => null, innerHTML:'', textContent:'', src:'' });
  let authCb;
  const ctx = { console:{ ...console, error(){} }, structuredClone, setTimeout:() => 0, clearTimeout(){}, setInterval:() => 0, clearInterval(){},
    requestAnimationFrame(){}, addEventListener(){}, navigator:{},
    document:{ getElementById:i => (nodes[i] ??= el()), querySelector:el, querySelectorAll:() => [], createElement:el, body:el() },
    firebase:{ initializeApp(){}, database:() => ({ ref }), auth:() => ({ onAuthStateChanged:f => { authCb = f; } }) },
    APP_CONFIG:{ firebase:{ apiKey:'x' }, emailjs:{ publicKey:'SUA_PUBLIC_KEY' } } };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['ocupacao.js', 'alunos.js', 'alunos-tela.js', 'vendas.js', 'vendas-tela.js'].forEach(f => vm.runInContext(read(f), ctx));
  vm.runInContext(read('app.js').split('/* ---------- PWA')[0], ctx);
  const run = s => vm.runInContext(s, ctx);
  return { data, reads, nodes, run, get, login: () => authCb({ email:'equipe@x' }), logout: () => authCb(null) };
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
test('cadeira extra e check-in mantêm a cópia certa', async () => {
  const a = boot({ config, seats:{ s1:{ B5:maria } } });
  await a.run('loadConfig()');
  const n = await a.run(`markSeatAsExtra('s1','A19')`);
  assert.deepEqual(a.get('ocupacao/s1/A19'), { status:'livre', extra:true, extraNumber:n });
  await a.run(`unmarkSeatAsExtra('s1','A19')`);
  assert.equal(a.get('ocupacao/s1/A19'), null);
  await a.run(`handleScannedText('STUDIOA|s1-B5')`);
  assert.equal(a.get('seats/s1/B5').checkin, true);
  assert.deepEqual(a.get('ocupacao/s1/B5'), { status:'vendido' });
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
