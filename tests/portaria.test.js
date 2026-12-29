const test = require('node:test');
const assert = require('node:assert/strict');
const { Portaria } = require('../assets/js/portaria.js');
const v = x => ({ status:'vendido', nome:'Marta', ...x });
const seats = {
  A1:v({ email:'m@x', codigo:'AAAA2222' }), A2:v({ email:'M@X ', nome:'Marta C' }), A3:v({ telefone:'(43) 99999-0001', email:'m@x', checkin:true }),
  B1:v({ telefone:'43999990001' }), C1:v({}), C2:v({}), D1:v({ alunoId:'k' }), D2:v({ alunoId:'k' }), E1:{ status:'aluno' }, F1:v({ telefone:'1' }), F2:v({ telefone:'1' })
};
const ctx = { sessao:'s1', seats:{ s1:seats, s2:{ A1:v({ codigo:'BBBB3333' }) } }, existe:s => ['s1','s2'].includes(s) };
const ler = l => Portaria.avaliar(l, ctx);

test('família: mesmo e-mail, telefone ou nome com aluno', () => {
  assert.deepEqual(Portaria.familia('A1', seats), ['A1','A2','A3']);
  assert.deepEqual(Portaria.familia('B1', seats), ['A3','B1']);
  assert.deepEqual(Portaria.familia('D1', seats), ['D1','D2']);
});
test('mesmo nome sem contato não junta desconhecidos', () => {
  assert.deepEqual(Portaria.familia('C1', seats), ['C1']);
  assert.deepEqual(Portaria.familia('F1', seats), ['F1']);
});
test('ingresso válido devolve quem falta entrar', () => {
  assert.deepEqual(ler({ sessao:'s1', cadeira:'A1', codigo:'AAAA2222' }), { tipo:'familia', cadeira:'A1', grupo:['A1','A2','A3'], faltam:['A1','A2'] });
});
test('outra sessão é recusada dizendo qual, pelo QR ou pelo código', () => {
  assert.deepEqual(ler({ sessao:'s2', cadeira:'A1', codigo:'BBBB3333' }), { tipo:'outra', sessao:'s2' });
  assert.deepEqual(ler({ codigo:'BBBB3333' }), { tipo:'outra', sessao:'s2' });
  assert.equal(ler({ sessao:'zz', cadeira:'A1', codigo:'' }).tipo, 'desconhecida');
});
test('código errado, cadeira de aluno, livre e inexistente', () => {
  assert.equal(ler({ sessao:'s1', cadeira:'A1', codigo:'' }).tipo, 'vencido');
  assert.equal(ler({ sessao:'s1', cadeira:'E1', codigo:'' }).tipo, 'aluno');
  assert.equal(ler({ sessao:'s1', cadeira:'Z9', codigo:'' }).tipo, 'livre');
  assert.equal(ler({ codigo:'ZZZZ9999' }).tipo, 'desconhecido');
  assert.equal(ler(null).tipo, 'naoIngresso');
});
test('sugere a sessão mais próxima de agora', () => {
  const s = [{ id:'a', date:'2027-11-28', time:'16:00' }, { id:'b', date:'2027-11-28', time:'20:00' }, { id:'c', date:'', time:'' }];
  assert.equal(Portaria.sessaoDeAgora(s, new Date('2027-11-28T19:20:00').getTime()), 'b');
  assert.equal(Portaria.sessaoDeAgora(s, new Date('2027-11-28T15:30:00').getTime()), 'a');
  assert.equal(Portaria.sessaoDeAgora([{ id:'c' }], 0), 'c');
  assert.equal(Portaria.sessaoDeAgora([], 0), null);
});
