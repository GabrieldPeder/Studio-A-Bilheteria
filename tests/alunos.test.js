const test = require('node:test');
const assert = require('node:assert/strict');
const { Alunos } = require('../assets/js/alunos.js');
const ids = () => { let n = 0; return p => p + (++n); };
const turmas = { gr:{ nome:'GR', sessoes:{ s2:true } }, urb:{ nome:'Danças Urbanas', sessoes:{ s1:true } } };

test('sessões vêm da turma; diferença do aluno é exceção', () => {
  const julia = { nome:'Júlia', turmas:{ urb:true }, sessoes:{ s2:{ v:true, com:'gr' } } };
  assert.deepEqual(Alunos.participa(julia, 's1', turmas), { base:true, dança:true, excecao:false });
  assert.deepEqual(Alunos.participa(julia, 's2', turmas), { base:false, dança:true, excecao:true });
  assert.deepEqual(Alunos.participa({ nome:'B' }, 's1', turmas), { base:false, dança:false, excecao:false });
  assert.deepEqual(Alunos.participa({ turmas:{ gr:true }, sessoes:{ s2:{ v:false } } }, 's2', turmas), { base:true, dança:false, excecao:true });
});
test('voltar ao padrão da turma remove a exceção', () => {
  assert.equal(Alunos.novaMarcacao({ turmas:{ gr:true } }, 's2', true, turmas, {}), null);
  assert.deepEqual(Alunos.novaMarcacao({ turmas:{ gr:true } }, 's1', true, turmas, { at:1, by:'x' }), { v:true, com:'', at:1, by:'x' });
});
test('turma apagada não quebra o aluno', () => {
  assert.equal(Alunos.participa({ turmas:{ velha:true } }, 's1', turmas).dança, false);
});
test('CSV do Excel brasileiro: ponto e vírgula, aspas e quebra dentro da célula', () => {
  assert.deepEqual(Alunos.lerCsv('Nome;Turma\r\n"Silva; Ana";"Ballet ""A"""\r\n\r\nBia;"G\nR"\r\n'),
    [['Nome','Turma'],['Silva; Ana','Ballet "A"'],['Bia','G\nR']]);
  assert.deepEqual(Alunos.lerCsv('Nome,Turma\nAna,GR'), [['Nome','Turma'],['Ana','GR']]);
});
test('CSV salvo com acentos do Windows é lido certo', () => {
  assert.equal(Alunos.decodificar(Uint8Array.from([0x4a,0xfa,0x6c,0x69,0x61])), 'Júlia');
  assert.equal(Alunos.decodificar(new TextEncoder().encode('\ufeffJúlia')), 'Júlia');
});
test('reconhece as colunas e pula o título da planilha', () => {
  const linhas = [['Matrículas 2027'],['Código','Nome do Aluno','Modalidade','Responsável','Celular','E-mail'],['1','Ana','GR','Maria','43','a@b']];
  assert.equal(Alunos.linhaDeTitulos(linhas), 1);
  assert.deepEqual(Alunos.acharColunas(linhas[1]), { nome:1, turma:2, responsavel:3, telefone:4, email:5 });
  assert.deepEqual(Alunos.acharColunas(['Nome do responsável','Nome','Turma']), { nome:1, turma:2, responsavel:0, telefone:-1, email:-1 });
});
const col = { nome:0, turma:1, responsavel:2, telefone:3, email:4 };
test('importação nova cria turmas e alunos e resume', () => {
  const p = Alunos.planejar([['Ana Silva','GR','Maria','43 9999','m@x'],['ana  silva','ballet','Maria','',''],['Bia','','',null,''],['','GR','x','','']], col, {}, turmas, ids());
  assert.equal(p.resumo.novos, 2);
  assert.deepEqual(p.resumo.turmasNovas, ['ballet']);
  assert.deepEqual(p.resumo.semTurma, ['Bia']);
  assert.equal(p.resumo.semNome, 1);
  const ana = Object.values(p.updates).find(x => x.nome === 'Ana Silva');
  assert.equal(Object.keys(ana.turmas).length, 2);
  assert.ok(ana.turmas.gr);
  assert.equal(ana.telefone, '43 9999');
});
test('alunos com o mesmo nome e responsáveis diferentes não se misturam', () => {
  const p = Alunos.planejar([['Ana Silva','GR','Maria','',''],['Ana Silva','GR','Carla','','']], col, {}, turmas, ids());
  assert.equal(p.resumo.novos, 2);
});
test('importar de novo preserva sessões, exceções e contatos em branco', () => {
  const alunos = { a1:{ nome:'Ana Silva', turmas:{ gr:true }, responsavel:'Maria', telefone:'1', email:'m@x', sessoes:{ s1:{ v:true } } }, p1:{ nome:'Bruno' }, z:{ nome:'Zoe', turmas:{ gr:true } } };
  const p = Alunos.planejar([['ANA SILVA','Danças urbanas','Maria','2','']], col, alunos, turmas, ids());
  assert.deepEqual(p.updates, { 'alunos/a1/turmas':{ urb:true }, 'alunos/a1/telefone':'2' });
  assert.equal(p.resumo.atualizados, 1);
  assert.deepEqual(p.resumo.foraDaPlanilha, ['Zoe']);
});
test('planilha sem turma não apaga a turma do aluno', () => {
  const p = Alunos.planejar([['Ana','','','','']], col, { a1:{ nome:'Ana', turmas:{ gr:true } } }, turmas, ids());
  assert.deepEqual(p.updates, {});
});
test('uma aba por turma: o nome da aba vira a turma', () => {
  const abas = [{ nome:'Ballet A', linhas:[['Ballet 2027'],['Aluno','Responsável'],['Ana','Maria'],['','']] }, { nome:'GR', linhas:[['Nome'],['Ana'],['Bia']] }, { nome:'Resumo', linhas:[['Total','3']] }];
  assert.equal(Alunos.umaAbaPorTurma(abas), true);
  assert.deepEqual(Alunos.juntarAbas(abas).slice(1), [['Ana','Ballet A','Maria','',''],['Ana','GR','','',''],['Bia','GR','','','']]);
  assert.equal(Alunos.umaAbaPorTurma([{ nome:'Lista', linhas:[['Aluno','Turma'],['Ana','GR']] }, { nome:'Notas', linhas:[['x']] }]), false);
});
