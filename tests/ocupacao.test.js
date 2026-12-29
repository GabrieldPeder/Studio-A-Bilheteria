const test = require('node:test');
const assert = require('node:assert/strict');
const { publicSeat, seatUpdates, diffOcupacao } = require('../assets/js/ocupacao.js');

const maria = { status:'vendido', nome:'Maria', telefone:'999', email:'m@x.com', obs:'pix', checkin:true };

test('cópia pública não leva dados do comprador', () => {
  assert.deepEqual(publicSeat(maria), { status:'vendido' });
});
test('convidado aparece ao público como ocupado', () => {
  assert.deepEqual(publicSeat({ ...maria, status:'convidado' }), { status:'vendido' });
});
test('cadeira extra mantém o número', () => {
  assert.deepEqual(publicSeat({ ...maria, extra:true, extraNumber:201 }), { status:'vendido', extra:true, extraNumber:201 });
});
test('cadeira liberada some da cópia pública', () => {
  assert.equal(publicSeat(null), null);
  assert.deepEqual(seatUpdates('s1', 'A1', null), { 'seats/s1/A1':null, 'ocupacao/s1/A1':null });
});
test('grava as duas cópias juntas', () => {
  assert.deepEqual(seatUpdates('s1', 'A1', maria), { 'seats/s1/A1':maria, 'ocupacao/s1/A1':{ status:'vendido' } });
});
test('conferência corrige só o que está diferente', () => {
  const seats = { s1:{ A1:maria, A2:maria } };
  const ocupacao = { _atualizadoEm:1, s1:{ A1:{ status:'vendido' }, A9:{ status:'vendido' } }, velha:{ B1:{ status:'vendido' } } };
  assert.deepEqual(diffOcupacao(seats, ocupacao), {
    'ocupacao/s1/A2':{ status:'vendido' }, 'ocupacao/s1/A9':null, 'ocupacao/velha/B1':null
  });
  assert.deepEqual(diffOcupacao(null, null), {});
});
