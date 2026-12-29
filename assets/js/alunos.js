/**
 * Regras do cadastro de alunos (sem tela e sem Firebase).
 * A turma define as sessões; o aluno guarda só o que for diferente dela.
 */
const Alunos = (()=>{
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  const limpo = s => String(s ?? '').replace(/\s+/g,' ').trim();
  const turmasDo = aluno => Object.keys((aluno && aluno.turmas) || {});

  function participa(aluno, sessionId, turmas){
    const base = turmasDo(aluno).some(t=> !!(turmas[t] && turmas[t].sessoes && turmas[t].sessoes[sessionId]));
    const marca = aluno.sessoes && aluno.sessoes[sessionId];
    const danca = marca ? !!marca.v : base;
    return { base, 'dança': danca, excecao: danca !== base };
  }
  // O que gravar quando a secretária marca/desmarca uma sessão do aluno (null = segue a turma).
  function novaMarcacao(aluno, sessionId, marcado, turmas, {at, by}){
    return marcado === participa(aluno, sessionId, turmas).base ? null : { v:marcado, com:'', at, by };
  }

  /* ---------- Leitura da planilha ---------- */
  function decodificar(bytes){
    try{ return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch(e){ return new TextDecoder('windows-1252').decode(bytes); } // CSV salvo pelo Excel no Windows
  }
  function lerCsv(texto){
    const primeira = texto.split('\n')[0];
    const sep = [';','\t',','].sort((a,b)=> primeira.split(b).length - primeira.split(a).length)[0];
    const linhas = []; let linha = [], cel = '', aspas = false;
    const fimCel = ()=>{ linha.push(cel); cel = ''; };
    const fimLinha = ()=>{ fimCel(); if(linha.some(c=>c.trim())) linhas.push(linha); linha = []; };
    for(let i=0; i<texto.length; i++){
      const c = texto[i];
      if(aspas){
        if(c !== '"') cel += c;
        else if(texto[i+1] === '"'){ cel += '"'; i++; }
        else aspas = false;
      }
      else if(c === '"') aspas = true;
      else if(c === sep) fimCel();
      else if(c === '\n') fimLinha();
      else if(c !== '\r') cel += c;
    }
    fimLinha();
    return linhas;
  }
  const PISTAS = {
    responsavel: /respons|\bmae\b|\bpai\b/,
    telefone: /telefone|celular|whats|contato|\bfone\b|\btel\b/,
    email: /e-?mail/,
    turma: /turma|modalidade|classe/,
    nome: /alun|nome/
  };
  function acharColunas(titulos){
    const t = titulos.map(norm), usadas = new Set(), col = {nome:-1, turma:-1, responsavel:-1, telefone:-1, email:-1};
    Object.entries(PISTAS).forEach(([campo, pista])=>{
      const i = t.findIndex((x,i)=> !usadas.has(i) && pista.test(x));
      if(i >= 0){ col[campo] = i; usadas.add(i); }
    });
    return col;
  }
  // Primeira linha com cara de título (planilhas costumam ter o nome da escola em cima).
  function linhaDeTitulos(linhas){
    const i = linhas.slice(0,15).findIndex(l=> Object.values(acharColunas(l)).filter(c=>c>=0).length >= 2);
    if(i >= 0) return i;
    // Só a coluna do nome: aceita a primeira linha que a tenha.
    return Math.max(0, linhas.slice(0,15).findIndex(l=> l.length < 4 && acharColunas(l).nome >= 0));
  }

  // Planilha com uma aba por turma: junta tudo numa lista só, com o nome da aba como turma.
  const TITULOS = ['Nome','Turma','Responsável','Telefone','E-mail'];
  function juntarAbas(abas){
    const linhas = [TITULOS];
    abas.forEach(a=>{
      const t = linhaDeTitulos(a.linhas), col = acharColunas(a.linhas[t] || []);
      if(col.nome < 0) return;
      const v = (l,c)=> col[c] >= 0 ? limpo(l[col[c]]) : '';
      a.linhas.slice(t+1).forEach(l=>{ if(v(l,'nome')) linhas.push([v(l,'nome'), v(l,'turma') || limpo(a.nome), v(l,'responsavel'), v(l,'telefone'), v(l,'email')]); });
    });
    return linhas;
  }
  // Parece uma aba por turma: duas ou mais abas com nome de aluno e sem coluna de turma.
  function umaAbaPorTurma(abas){
    return abas.filter(a=>{ const c = acharColunas(a.linhas[linhaDeTitulos(a.linhas)] || []); return c.nome >= 0 && c.turma < 0; }).length >= 2;
  }

  /* ---------- Importação ---------- */
  // Mesmo nome: é a mesma pessoa, a não ser que responsável e telefone informados sejam todos diferentes.
  function mesmaPessoa(a, b){
    const pares = [[norm(a.responsavel), norm(b.responsavel)], [String(a.telefone||'').replace(/\D/g,''), String(b.telefone||'').replace(/\D/g,'')]]
      .filter(([x,y])=> x && y);
    return !pares.length || pares.some(([x,y])=> x === y);
  }
  function planejar(linhas, col, alunos, turmas, novoId){
    const updates = {}, resumo = { novos:0, atualizados:0, turmasNovas:[], porTurma:{}, semTurma:[], semNome:0, foraDaPlanilha:[] };
    const val = (l, campo)=> col[campo] >= 0 ? limpo(l[col[campo]]) : '';
    const turmaPorNome = {};
    Object.entries(turmas).forEach(([id,t])=>{ turmaPorNome[norm(t.nome)] = id; });

    const pessoas = [];
    linhas.forEach(l=>{
      const p = { nome:val(l,'nome'), responsavel:val(l,'responsavel'), telefone:val(l,'telefone'), email:val(l,'email') };
      const nomesTurma = val(l,'turma').split(/[;,]/).map(limpo).filter(Boolean);
      if(!p.nome){ if(l.some(c=>limpo(c))) resumo.semNome++; return; }
      let alvo = pessoas.find(x=> norm(x.nome) === norm(p.nome) && mesmaPessoa(x, p));
      if(!alvo){ alvo = Object.assign(p, {turmas:{}}); pessoas.push(alvo); }
      else ['responsavel','telefone','email'].forEach(c=>{ alvo[c] = alvo[c] || p[c]; });
      nomesTurma.forEach(nome=>{
        let id = turmaPorNome[norm(nome)];
        if(!id){
          id = turmaPorNome[norm(nome)] = novoId('t');
          updates['turmas/'+id] = { nome };
          resumo.turmasNovas.push(nome);
        }
        alvo.turmas[id] = true;
      });
    });

    const usados = new Set();
    pessoas.forEach(p=>{
      const iguais = Object.keys(alunos).filter(id=> !usados.has(id) && norm(alunos[id].nome) === norm(p.nome));
      const unico = iguais.length === 1 && pessoas.filter(x=> norm(x.nome) === norm(p.nome)).length === 1;
      const id = unico ? iguais[0] : iguais.find(i=> mesmaPessoa(alunos[i], p));
      const nTurmas = Object.keys(p.turmas);
      const finais = nTurmas.length ? nTurmas : (id ? turmasDo(alunos[id]) : []);
      finais.forEach(t=>{
        const nome = (turmas[t] || updates['turmas/'+t] || {}).nome;
        if(nome) resumo.porTurma[nome] = (resumo.porTurma[nome]||0) + 1;
      });
      if(!finais.length) resumo.semTurma.push(p.nome);
      if(!id){ resumo.novos++; updates['alunos/'+novoId('a')] = p; return; }
      usados.add(id); resumo.atualizados++;
      const atual = alunos[id];
      if(nTurmas.length && nTurmas.slice().sort().join() !== turmasDo(atual).sort().join()) updates['alunos/'+id+'/turmas'] = p.turmas;
      ['responsavel','telefone','email'].forEach(c=>{ if(p[c] && p[c] !== (atual[c]||'')) updates['alunos/'+id+'/'+c] = p[c]; });
    });
    resumo.foraDaPlanilha = Object.keys(alunos).filter(id=> !usados.has(id) && turmasDo(alunos[id]).length).map(id=>alunos[id].nome);
    return { updates, resumo };
  }
  return { norm, turmasDo, participa, novaMarcacao, decodificar, lerCsv, acharColunas, linhaDeTitulos, juntarAbas, umaAbaPorTurma, planejar };
})();
if(typeof module !== 'undefined') module.exports = { Alunos };
