/**
 * Regras da portaria (sem tela, sem câmera e sem Firebase).
 */
const Portaria = (()=>{
  const A = typeof Alunos !== 'undefined' ? Alunos : require('./alunos.js').Alunos;
  const V = typeof Vendas !== 'undefined' ? Vendas : require('./vendas.js').Vendas;
  const fone = d => { const n = String(d.telefone||'').replace(/\D/g,''); return n.length >= 8 ? n : ''; };

  // Ingressos do mesmo comprador na sessão. Só o nome igual não basta: juntaria desconhecidos.
  function familia(cadeira, seats){
    const x = seats[cadeira];
    const junto = d => (A.norm(x.email) && A.norm(x.email) === A.norm(d.email))
      || (fone(x) && fone(x) === fone(d))
      || (x.alunoId && x.alunoId === d.alunoId && A.norm(x.nome) === A.norm(d.nome));
    return Object.keys(seats).filter(id=> id === cadeira || (V.vendida(seats[id]) && junto(seats[id]))).sort((a,b)=> a.localeCompare(b, 'pt-BR', {numeric:true}));
  }
  // lido: resultado de Numeracao.lerIngresso. ctx: {sessao, seats:{sessão:{cadeira}}, existe(sessão)}
  function avaliar(lido, ctx){
    if(!lido) return { tipo:'naoIngresso' };
    let { sessao, cadeira } = lido;
    if(!sessao){
      const ordem = [ctx.sessao, ...Object.keys(ctx.seats).filter(s=> s !== ctx.sessao && ctx.existe(s))];
      for(const s of ordem){
        cadeira = Object.keys(ctx.seats[s]||{}).find(id=> ctx.seats[s][id].codigo === lido.codigo);
        if(cadeira){ sessao = s; break; }
      }
      if(!sessao) return { tipo:'desconhecido' };
    }
    if(!ctx.existe(sessao)) return { tipo:'desconhecida' };
    if(sessao !== ctx.sessao) return { tipo:'outra', sessao };
    const seats = ctx.seats[sessao] || {}, d = seats[cadeira];
    if(!V.vendida(d)) return { tipo: d && d.status === 'aluno' ? 'aluno' : 'livre', cadeira };
    if(d.codigo && d.codigo !== lido.codigo) return { tipo:'vencido', cadeira };
    const grupo = familia(cadeira, seats);
    return { tipo:'familia', cadeira, grupo, faltam:grupo.filter(id=>!seats[id].checkin) };
  }
  function sessaoDeAgora(sessoes, agora){
    const dist = s => { const t = new Date((s.date||'')+'T'+(s.time||'00:00')+':00').getTime(); return isNaN(t) ? Infinity : Math.abs(t - agora); };
    return sessoes.length ? sessoes.slice().sort((a,b)=> dist(a) < dist(b) ? -1 : dist(a) > dist(b) ? 1 : 0)[0].id : null;
  }
  return { familia, avaliar, sessaoDeAgora };
})();
if(typeof module !== 'undefined') module.exports = { Portaria };
