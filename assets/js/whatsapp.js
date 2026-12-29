/**
 * WhatsApp por link comum (sem API) e ingresso dentro do link. Sem tela e sem Firebase.
 * Usado pelo site e por ingresso.html.
 */
const Zap = (()=>{
  const DIG = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

  // Número no formato do WhatsApp (com 55), ou '' se faltar o DDD.
  function telefone(t){
    const s = String(t||'').trim(), n = s.replace(/\D/g,'').replace(/^0+/,'');
    if(s.startsWith('+')) return n.length >= 10 && n.length <= 15 ? n : '';
    if(n.length === 10 || n.length === 11) return '55'+n;
    return (n.length === 12 || n.length === 13) && n.startsWith('55') ? n : '';
  }
  // O WhatsApp do computador troca por "�" os emojis que chegam pelo link; sem eles a mensagem chega inteira.
  const semEmoji = t => String(t).replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, '').replace(/[ \t]+$/gm, '').replace(/^[ \t]+/gm, '');
  const link = (tel, texto)=> 'https://wa.me/'+telefone(tel)+'?text='+encodeURIComponent(semEmoji(texto));

  function dataBR(d, comDia){
    if(!d) return '';
    const x = new Date(d+'T12:00:00');
    if(isNaN(x)) return '';
    const s = d.split('-').reverse().join('/');
    return comDia ? s+' ('+['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'][x.getDay()]+')' : s;
  }
  const quando = (data, hora)=> [dataBR(data), hora].filter(Boolean).join(' às ') || 'data a confirmar';

  /* ----- Ingresso no link: JSON em base 62, só letras e números (o WhatsApp não corta nem formata) ----- */
  const soma = b => b.reduce((s,x)=> (s*31 + x) % 251, 7);
  function codificar(i){
    const b = [...new TextEncoder().encode(JSON.stringify([i.show, i.data, i.hora, i.nome, i.sessao, i.cadeiras.map(c=>[c.id, c.label, c.codigo, c.cortesia?1:0])]))];
    let n = BigInt('0x01'+[...b, soma(b)].map(x=>x.toString(16).padStart(2,'0')).join('')), s = '';
    while(n > 0n){ s = DIG[Number(n % 62n)] + s; n /= 62n; }
    return s;
  }
  function decodificar(t){
    try{
      t = String(t||'').replace(/^#/, '');
      if(!/^[0-9A-Za-z]{20,6000}$/.test(t)) return null;
      let n = 0n;
      for(const c of t) n = n*62n + BigInt(DIG.indexOf(c));
      let h = n.toString(16);
      if(h.length % 2) h = '0'+h;
      const b = h.match(/../g).map(x=>parseInt(x,16));
      if(b.shift() !== 1 || b.pop() !== soma(b)) return null;
      const [show, data, hora, nome, sessao, cs] = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Uint8Array.from(b)));
      if(![show,data,hora,nome,sessao].every(x=> typeof x === 'string') || !Array.isArray(cs) || !cs.length || cs.length > 60) return null;
      return { show, data, hora, nome, sessao, cadeiras: cs.map(([id,label,codigo,c])=>({ id:String(id), label:String(label), codigo:String(codigo), cortesia:!!c })) };
    }catch(e){ return null; }
  }
  const qr = (sessao, c)=> 'STUDIOA|'+sessao+'-'+c.id+(c.codigo ? '-'+c.codigo : '');

  /* ----- Mensagens ----- */
  function mensagemIngresso(i, url){
    const varios = i.cadeiras.length > 1, nome = (i.nome||'').trim().split(/\s+/)[0];
    return `Olá${nome?', '+nome:''}! ${varios?'Seus ingressos':'Seu ingresso'} do Studio A\n\n*${i.show}*\n${quando(i.data, i.hora)}\n${varios?'Cadeiras':'Cadeira'}: *${i.cadeiras.map(c=>c.label).join(', ')}*\n\nAbra o link e mostre o QR Code na entrada. Não repasse: ele vale como ingresso.\n${url}`;
  }
  const lista = nomes => nomes.length < 2 ? (nomes[0]||'') : nomes.slice(0,-1).join(', ')+' e '+nomes[nomes.length-1];
  function comunicado(d){
    const linhas = [
      d.dia && `*Dia:* ${dataBR(d.dia, true)}`, d.horario && `*Horário:* ${d.horario}`, d.local && `*Local:* ${d.local}`, d.limite && `*Limite:* ${d.limite} ingressos por aluno`
    ].filter(Boolean);
    const t = (d.turmas||[]).map(x=>`*${x}*`);
    return `Olá, famílias ${t.length > 1 ? 'das turmas' : 'da turma'} ${lista(t)}!\n\nVem aí a venda dos ingressos de *${d.show}* (${quando(d.data, d.hora)}).\n\n${linhas.join('\n')}${d.obs?'\n\n'+d.obs:''}\n\nEsperamos vocês!\nStudio A`;
  }
  // A saudação às turmas não serve para uma pessoa só.
  const paraAluno = (texto, nome)=> texto.replace(/^Olá, famílias .*$/m, ()=> `Olá! Mensagem para a família de *${nome}*.`);
  // Aviso de data estranha ('' = tudo certo). Datas em AAAA-MM-DD.
  function conferirDia(dia, sessao, hoje){
    if(!dia) return '';
    if(dia < hoje) return `${dataBR(dia, true)} já passou. Confira o ano.`;
    if(sessao && dia > sessao) return `${dataBR(dia, true)} é depois do espetáculo (${dataBR(sessao)}).`;
    return '';
  }
  // Dança na sessão, mas nenhuma das turmas dele está entre as que vão receber no grupo.
  function foraDosGrupos(sessao, escolhidas, alunos, turmas){
    const A = typeof Alunos !== 'undefined' ? Alunos : require('./alunos.js').Alunos;
    return Object.keys(alunos).filter(id=> A.participa(alunos[id], sessao, turmas)['dança'] && !A.turmasDo(alunos[id]).some(t=>escolhidas.includes(t)))
      .sort((a,b)=> String(alunos[a].nome).localeCompare(String(alunos[b].nome), 'pt-BR'));
  }
  return { telefone, link, dataBR, quando, codificar, decodificar, qr, mensagemIngresso, comunicado, paraAluno, conferirDia, foraDosGrupos };
})();
if(typeof module !== 'undefined') module.exports = { Zap };
