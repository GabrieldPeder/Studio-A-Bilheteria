/**
 * Regras da venda por aluno (sem tela e sem Firebase).
 * O saldo é sempre calculado pelas cadeiras vendidas: liberar uma cadeira devolve o ingresso.
 */
const Vendas = (()=>{
  const A = typeof Alunos !== 'undefined' ? Alunos : require('./alunos.js').Alunos;
  const vendida = d => !!d && (d.status === 'vendido' || d.status === 'convidado');
  const digitos = s => String(s || '').replace(/\D/g, '');

  // "ignorar": cadeiras ("sessão/cadeira") que estão sendo editadas agora e não devem contar.
  function usados(alunoId, seats, sessoes, ignorar){
    return sessoes.reduce((n, s)=> n + Object.entries(seats[s] || {})
      .filter(([id,d])=> d && d.status === 'vendido' && d.alunoId === alunoId && !(ignorar && ignorar.has(s+'/'+id))).length, 0);
  }
  // Divide as cadeiras entre os alunos, uma para cada: primeiro quem dança na sessão e tem saldo.
  function distribuir(cadeiras, alunoIds, ctx){
    const resta = {};
    alunoIds.forEach(id=>{ resta[id] = ctx.saldo(id); });
    const grupos = [alunoIds.filter(id=> ctx.danca(id)), alunoIds.filter(id=> !ctx.danca(id))];
    let vez = 0;
    return cadeiras.map(()=>{
      for(const grupo of grupos){
        const comSaldo = grupo.filter(id=> resta[id] > 0);
        if(!comSaldo.length) continue;
        let id;
        do { id = grupo[vez++ % grupo.length]; } while(resta[id] <= 0);
        resta[id]--;
        return id;
      }
      return grupos[0][0] || alunoIds[0] || '';
    });
  }
  // Acrescenta "fora" a cada item: 'saldo' (passou do limite) e/ou 'sessao' (não dança nela).
  function foraDaRegra(itens, ctx){
    const resta = {};
    return itens.map(i=>{
      const fora = [];
      if(i.alunoId){
        if(!(i.alunoId in resta)) resta[i.alunoId] = ctx.saldo(i.alunoId);
        if(!i.cortesia && resta[i.alunoId]-- <= 0) fora.push('saldo');
        if(!ctx.danca(i.alunoId)) fora.push('sessao');
      }
      return Object.assign({}, i, { fora });
    });
  }
  function irmaos(ids, alunos){
    const nomes = new Set(), fones = new Set();
    ids.forEach(id=>{
      const a = alunos[id] || {};
      if(A.norm(a.responsavel)) nomes.add(A.norm(a.responsavel));
      if(digitos(a.telefone).length >= 8) fones.add(digitos(a.telefone));
    });
    return Object.keys(alunos).filter(id=> !ids.includes(id) && (nomes.has(A.norm(alunos[id].responsavel)) || fones.has(digitos(alunos[id].telefone))));
  }
  // Nova versão de uma cadeira editada, sem perder o que não foi editado (check-in, envio, nº extra).
  function editar(atual, novo){
    atual = atual || {};
    const extra = atual.extra ? { extra:true, extraNumber:atual.extraNumber } : {};
    if(!vendida(novo)) return Object.assign({ status:novo.status, nome:'', telefone:'', email:'', obs:'' }, extra);
    const base = vendida(atual) ? Object.assign({}, atual) : extra;
    const r = Object.assign({}, base, novo);
    if(A.norm(base.email) !== A.norm(r.email)){ delete r.emailSent; delete r.emailSentAt; }
    if(digitos(base.telefone) !== digitos(r.telefone)) delete r.zapAt;
    if(!r.alunoId){ delete r.alunoId; delete r.alunoNome; }
    if(!r.alunoId || r.alunoId !== base.alunoId){
      if(!novo.fora) delete r.fora;
      if(!novo.autorizado) delete r.autorizado;
    }
    if(r.fora && !r.fora.length) delete r.fora;
    if(!r.autorizado) delete r.autorizado;
    return r;
  }
  // Dança na sessão, ainda tem saldo e não tem nenhum ingresso dela.
  function faltam(sessionId, alunos, seats, ctx){
    const tem = new Set(Object.values(seats[sessionId] || {}).filter(vendida).map(d=>d.alunoId));
    return Object.keys(alunos).filter(id=> ctx.danca(id) && ctx.saldo(id) > 0 && !tem.has(id));
  }
  function mudou(antes, agora){
    const chave = d => d ? JSON.stringify(Object.keys(d).sort().map(k=>[k, d[k]])) : '';
    return chave(antes) !== chave(agora);
  }
  return { vendida, usados, distribuir, foraDaRegra, irmaos, editar, faltam, mudou };
})();
if(typeof module !== 'undefined') module.exports = { Vendas };
