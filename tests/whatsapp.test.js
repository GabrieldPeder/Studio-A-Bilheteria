const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Zap } = require('../assets/js/whatsapp.js');
const { Numeracao } = require('../assets/js/numeracao.js');

test('telefone: aceita os formatos comuns e recusa sem DDD', () => {
  assert.equal(Zap.telefone('(43) 99999-0001'), '5543999990001');
  assert.equal(Zap.telefone('043 3523-1234'), '554335231234');
  assert.equal(Zap.telefone('+55 43 99999 0001'), '5543999990001');
  assert.equal(Zap.telefone('+1 415 555 0172'), '14155550172');
  ['99999-0001', '', null, 'não tem', '43 99'].forEach(x => assert.equal(Zap.telefone(x), ''));
});
test('link com e sem número', () => {
  assert.equal(Zap.link('43999990001', 'Olá & tchau #1'), 'https://wa.me/5543999990001?text=Ol%C3%A1%20%26%20tchau%20%231');
  assert.equal(Zap.link('', 'oi'), 'https://wa.me/?text=oi');
});
const ingresso = { show:'O Rei do Show ✨', data:'2027-11-28', hora:'18:00', nome:'Marta "Zé" Peçanha', sessao:'s_ab12', cadeiras:[{ id:'B5', label:'B22', codigo:'K7QM2XPD', cortesia:false }, { id:'B6', label:'B23', codigo:'', cortesia:true }] };
test('ingresso vai e volta pelo link, só com letras e números', () => {
  const t = Zap.codificar(ingresso);
  assert.match(t, /^[0-9A-Za-z]+$/);
  assert.deepEqual(Zap.decodificar(t), ingresso);
  assert.deepEqual(Zap.decodificar('#' + t), ingresso);
});
test('dez cadeiras cabem num link razoável', () => {
  const cadeiras = Array.from({ length:10 }, (_, i) => ({ id:'B' + (i+1), label:'B' + (i+20), codigo:'K7QM2XPD', cortesia:false }));
  assert.ok(Zap.codificar({ ...ingresso, cadeiras }).length < 700);
});
test('link cortado ou inventado não quebra a página', () => {
  const t = Zap.codificar(ingresso);
  ['', '#', 'abc', t.slice(0, -5), t.slice(5), t + 'x', '!!!', '%%%'].forEach(x => assert.equal(Zap.decodificar(x), null, x));
});
test('o QR da página é o que a portaria lê', () => {
  assert.equal(Zap.qr('s_ab12', ingresso.cadeiras[0]), 'STUDIOA|s_ab12-B5-K7QM2XPD');
  assert.deepEqual(Numeracao.lerIngresso(Zap.qr('s_ab12', ingresso.cadeiras[0])), { sessao:'s_ab12', cadeira:'B5', codigo:'K7QM2XPD' });
  assert.equal(Zap.qr('s_ab12', ingresso.cadeiras[1]), 'STUDIOA|s_ab12-B6');
});
test('mensagem do ingresso', () => {
  const m = Zap.mensagemIngresso(ingresso, 'https://x/i#abc');
  assert.match(m, /Marta/); assert.match(m, /28\/11\/2027 às 18:00/); assert.match(m, /Cadeiras: \*B22, B23\*/); assert.match(m, /https:\/\/x\/i#abc$/);
});
const dados = { show:'Rei do Show', data:'2027-11-28', hora:'18:00', dia:'2027-10-05', horario:'das 9h às 17h', local:'', limite:5, obs:'', turmas:['CIA','Danças Urbanas','GR'] };
test('uma mensagem para todas as turmas, sem linhas vazias', () => {
  const m = Zap.comunicado(dados);
  assert.match(m, /^Olá, famílias das turmas \*CIA\*, \*Danças Urbanas\* e \*GR\*!/);
  assert.match(m, /05\/10\/2027 \(terça-feira\)/); assert.match(m, /5 ingressos por aluno/); assert.doesNotMatch(m, /Local/);
  assert.match(Zap.comunicado({ ...dados, turmas:['CIA'] }), /^Olá, famílias da turma \*CIA\*!/);
  assert.match(Zap.paraAluno(m, 'Júlia $&'), /^Olá! Mensagem para a família de \*Júlia \$&\*\.\n\nVem aí/);
});
test('nenhum emoji vai no link, nem os digitados', () => {
  const t = u => new URL(u).searchParams.get('text');
  assert.equal(t(Zap.link('', 'Olá! 🩰\n📅 Dia ✅ ção ❤️')), 'Olá!\nDia  ção');
  [Zap.comunicado(dados), Zap.mensagemIngresso(ingresso, 'https://x')].forEach(m => assert.doesNotMatch(t(Zap.link('', m)), /[^\u0000-\u00FF]/));
});
test('avisa data de venda que já passou ou é depois do espetáculo', () => {
  assert.match(Zap.conferirDia('2025-12-30', '2026-12-30', '2026-12-29'), /já passou/);
  assert.match(Zap.conferirDia('2027-12-01', '2027-11-28', '2026-12-29'), /depois do espetáculo/);
  assert.equal(Zap.conferirDia('2026-12-29', '2026-12-30', '2026-12-29'), '');
  assert.equal(Zap.conferirDia('', '2027-11-28', '2026-12-29'), '');
});
test('quem dança na sessão mas não recebe pelo grupo', () => {
  const turmas = { gr:{ nome:'GR', sessoes:{ s1:true } }, urb:{ nome:'Urbanas' } };
  const alunos = { a:{ nome:'Ana', turmas:{ gr:true } }, j:{ nome:'Júlia', turmas:{ urb:true }, sessoes:{ s1:{ v:true, com:'gr' } } }, b:{ nome:'Bruno', sessoes:{ s1:{ v:true } } }, z:{ nome:'Zoe', turmas:{ urb:true } } };
  assert.deepEqual(Zap.foraDosGrupos('s1', ['gr'], alunos, turmas), ['b','j']);
  assert.deepEqual(Zap.foraDosGrupos('s1', ['gr','urb'], alunos, turmas), ['b']);
});
test('a página do ingresso usa a versão atual', () => {
  const html = fs.readFileSync(path.join(__dirname, '../ingresso.html'), 'utf8');
  const { versao } = JSON.parse(fs.readFileSync(path.join(__dirname, '../versao.json'), 'utf8'));
  const locais = [...html.matchAll(/(?:src|href)="(assets\/(?:js|css)[^"]+)"/g)].map(m => m[1]);
  assert.ok(locais.length >= 2); locais.forEach(l => assert.ok(l.endsWith('?v=' + versao), l));
  assert.doesNotMatch(html, /firebase/i);
});
