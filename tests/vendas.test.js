const test = require('node:test');
const assert = require('node:assert/strict');
const { Vendas } = require('../assets/js/vendas.js');
const { publicSeat } = require('../assets/js/ocupacao.js');
const v = (alunoId, x = {}) => ({ status:'vendido', nome:'Maria', alunoId, ...x });
const seats = { s1:{ A1:v('a'), A2:v('a', { status:'convidado' }), A3:v('b') }, s2:{ B1:v('a') }, antiga:{ C1:v('a') } };

test('saldo conta vendas de todas as sessões cadastradas, sem cortesias', () => {
  assert.equal(Vendas.usados('a', seats, ['s1','s2']), 2);
  assert.equal(Vendas.usados('a', seats, ['s1','s2'], new Set(['s1/A1'])), 1);
  assert.equal(Vendas.usados('x', seats, ['s1','s2']), 0);
});
const ctx = (saldos, dancam) => ({ saldo:id => saldos[id], danca:id => dancam.includes(id) });
test('divide os ingressos entre irmãos, respeitando saldo e sessão', () => {
  assert.deepEqual(Vendas.distribuir(['1','2','3','4'], ['a','b'], ctx({ a:5, b:5 }, ['a','b'])), ['a','b','a','b']);
  assert.deepEqual(Vendas.distribuir(['1','2','3'], ['a','b'], ctx({ a:1, b:5 }, ['a','b'])), ['a','b','b']);
  assert.deepEqual(Vendas.distribuir(['1','2','3'], ['a','b'], ctx({ a:2, b:5 }, ['a'])), ['a','a','b']);
  assert.deepEqual(Vendas.distribuir(['1','2'], ['a'], ctx({ a:0 }, ['a'])), ['a','a']);
});
test('marca só o que passou do saldo, e avisa quem não dança', () => {
  const itens = [{ seat:'1', alunoId:'a' }, { seat:'2', alunoId:'a', cortesia:true }, { seat:'3', alunoId:'a' }, { seat:'4', alunoId:'b' }, { seat:'5', alunoId:'' }];
  assert.deepEqual(Vendas.foraDaRegra(itens, ctx({ a:1, b:3 }, ['a'])).map(i => i.fora), [[], [], ['saldo'], ['sessao'], []]);
});
test('sugere irmãos por responsável ou telefone', () => {
  const alunos = { a:{ nome:'Ana', responsavel:'Maria  Silva', telefone:'(43) 99999-0001' }, b:{ nome:'Bia', responsavel:'maria silva' }, c:{ nome:'Caio', telefone:'43999990001' }, d:{ nome:'Duda', responsavel:'' } };
  assert.deepEqual(Vendas.irmaos(['a'], alunos), ['b','c']);
  assert.deepEqual(Vendas.irmaos(['d'], alunos), []);
});
test('editar comprador preserva check-in e e-mail enviado', () => {
  const atual = v('a', { email:'m@x', telefone:'1', checkin:true, checkinAt:9, emailSent:true, emailSentAt:8, extra:true, extraNumber:201 });
  const r = Vendas.editar(atual, { status:'vendido', nome:'Maria S', telefone:'2', email:'M@x ', obs:'', alunoId:'a', alunoNome:'Ana' });
  assert.equal(r.checkin, true); assert.equal(r.emailSent, true); assert.equal(r.extraNumber, 201); assert.equal(r.telefone, '2');
});
test('trocar o e-mail deixa o envio pendente', () => {
  const r = Vendas.editar(v('a', { email:'m@x', emailSent:true, emailSentAt:8, checkin:true }), { status:'vendido', nome:'M', email:'novo@x', alunoId:'a' });
  assert.equal('emailSent' in r, false); assert.equal('emailSentAt' in r, false); assert.equal(r.checkin, true);
});
test('deixar de ser venda limpa aluno e check-in, mantém número extra', () => {
  assert.deepEqual(Vendas.editar(v('a', { checkin:true, extra:true, extraNumber:201 }), { status:'livre', nome:'x', alunoId:'a' }),
    { status:'livre', nome:'', telefone:'', email:'', obs:'', extra:true, extraNumber:201 });
});
test('cadeira livre vendida não herda nada antigo', () => {
  assert.deepEqual(Vendas.editar({ status:'livre', checkin:true }, { status:'vendido', nome:'M', alunoId:'' }), { status:'vendido', nome:'M' });
});
test('quem falta comprar nesta sessão', () => {
  assert.deepEqual(Vendas.faltam('s1', { a:{ nome:'Ana' }, b:{ nome:'Bia' }, c:{ nome:'Caio' }, d:{ nome:'Duda' } }, seats, ctx({ a:3, b:4, c:5, d:0 }, ['a','b','c','d'])), ['c']);
});
test('detecta que a cadeira mudou', () => {
  assert.equal(Vendas.mudou(undefined, null), false);
  assert.equal(Vendas.mudou({ status:'vendido', nome:'M' }, { nome:'M', status:'vendido' }), false);
  assert.equal(Vendas.mudou(null, v('a')), true);
});
test('aluno nunca vai para a cópia pública', () => {
  assert.deepEqual(publicSeat(v('a', { alunoNome:'Ana', fora:['saldo'], autorizado:'X' })), { status:'vendido' });
});
test('trocar o telefone deixa o envio por WhatsApp pendente', () => {
  const base = v('a', { telefone:'43 1', zapAt:5 });
  assert.equal(Vendas.editar(base, { status:'vendido', nome:'M', telefone:'(43) 1', alunoId:'a' }).zapAt, 5);
  assert.equal('zapAt' in Vendas.editar(base, { status:'vendido', nome:'M', telefone:'43 2', alunoId:'a' }), false);
});
