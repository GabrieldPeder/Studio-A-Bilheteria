const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Numeracao } = require('../assets/js/numeracao.js');
const layout = [{ row:'A', left:1, center:2, right:1 }, { row:'B', left:1, center:2, right:0 }];
const status = o => id => o[id] || 'livre';

test('conta de 1 a N pulando aluno e fora de uso', () => {
  assert.deepEqual(Numeracao.montar(layout, status({ A4:'aluno', A2:'indisponivel' })), { mapa:{ A1:1, A3:2, B1:3, B2:4, B3:5 }, ultimo:5 });
});
test('cadeira liberada depois ganha o próximo número, sem mudar as outras', () => {
  const n = { mapa:{ A1:1, A2:2 }, ultimo:2, travadaEm:9 };
  assert.deepEqual(Numeracao.acrescentar(n, ['A4','A1','B1']), { mapa:{ A1:1, A2:2, A4:3, B1:4 }, ultimo:4, travadaEm:9 });
  assert.deepEqual(n.mapa, { A1:1, A2:2 });
});
test('código do ingresso: 8 caracteres sem letras que confundem', () => {
  const c = new Set(Array.from({ length:500 }, () => Numeracao.novoCodigo()));
  assert.equal(c.size, 500);
  c.forEach(x => assert.match(x, /^[A-HJKMNP-Z2-9]{8}$/));
});
test('lê o QR novo, o antigo e o código digitado', () => {
  assert.deepEqual(Numeracao.lerIngresso('STUDIOA|s_ab12-B5-K7QM2XPD'), { sessao:'s_ab12', cadeira:'B5', codigo:'K7QM2XPD' });
  assert.deepEqual(Numeracao.lerIngresso('STUDIOA|S1_1-a12'), { sessao:'s1_1', cadeira:'A12', codigo:'' });
  assert.deepEqual(Numeracao.lerIngresso('k7qm-2xpd'), { codigo:'K7QM2XPD' });
  assert.deepEqual(Numeracao.lerIngresso('s1-b5'), { sessao:'s1', cadeira:'B5', codigo:'' });
  assert.equal(Numeracao.lerIngresso('https://outro.site'), null);
  assert.equal(Numeracao.lerIngresso('oi'), null);
});
test('todos os arquivos do site usam a mesma versão', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const { versao } = JSON.parse(fs.readFileSync(path.join(__dirname, '../versao.json'), 'utf8'));
  const locais = [...html.matchAll(/(?:src|href)="(assets\/(?:js|css)[^"]+)"/g)].map(m => m[1]);
  assert.ok(locais.length > 5);
  locais.forEach(l => assert.ok(l.endsWith('?v=' + versao), l));
  assert.ok(html.includes(`window.APP_VERSAO = "${versao}"`));
});
