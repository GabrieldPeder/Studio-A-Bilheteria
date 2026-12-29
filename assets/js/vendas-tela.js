/* ---------- Venda por aluno (Painel de Controle) ---------- */
let vendaAlunos = [];      // alunos da venda em andamento
let vendaListenersSessoes = {};
const VENDA_LIMITE_PADRAO = 5;

function limitePorAluno(){
  const n = Number(CONFIG && CONFIG.limitePorAluno);
  return Number.isInteger(n) && n > 0 ? n : VENDA_LIMITE_PADRAO;
}
function idsDasSessoes(){
  return (CONFIG.shows||[]).flatMap(s=> (s.sessions||[]).map(se=>se.id));
}
// Mantém as vendas de todas as sessões atualizadas enquanto o Painel está aberto: o saldo soma todas.
function acompanharVendas(){
  ouvirAlunos();
  idsDasSessoes().forEach(id=>{
    if(vendaListenersSessoes[id]) return;
    const ref = db.ref('seats/'+id);
    const cb = snap=>{ SEATS_CACHE[id] = snap.val() || {}; desenharVenda(); };
    vendaListenersSessoes[id] = [ref, cb];
    ref.on('value', cb, e=> console.error('Erro ao acompanhar a sessão '+id, e));
  });
}
function pararVendas(){
  Object.values(vendaListenersSessoes).forEach(([ref, cb])=> ref.off('value', cb));
  vendaListenersSessoes = {};
  vendaAlunos = [];
}
function contextoVenda(ignorar){
  const sessoes = idsDasSessoes();
  return {
    saldo: id => limitePorAluno() - Vendas.usados(id, SEATS_CACHE, sessoes, ignorar),
    danca: id => !!ALUNOS[id] && Alunos.participa(ALUNOS[id], currentSessionId, TURMAS)['dança']
  };
}
function nomesTurmas(id){
  return Alunos.turmasDo(ALUNOS[id]).filter(t=>TURMAS[t]).map(t=>TURMAS[t].nome).join(', ') || 'sem turma';
}
function buscarAlunos(termo, excluir){
  const t = Alunos.norm(termo);
  return porNome(ALUNOS).map(([id])=>id).filter(id=> !(excluir||[]).includes(id) && (!t || Alunos.norm(ALUNOS[id].nome+' '+(ALUNOS[id].responsavel||'')).includes(t)));
}
function linhaBusca(id, ctx){
  const s = ctx.saldo(id);
  return `<button type="button" class="va-opcao" data-escolher="${id}"><span><b>${escapeHtml(ALUNOS[id].nome)}</b><small>${escapeHtml(nomesTurmas(id))}${ALUNOS[id].responsavel?' · resp. '+escapeHtml(ALUNOS[id].responsavel):''}</small></span><span class="${s>0?'':'al-aviso'}">saldo ${s}</span></button>`;
}
// Contato para preencher a venda: o do cadastro ou, se faltar, o da última compra do aluno.
function contatoDoAluno(id){
  const a = ALUNOS[id] || {};
  const ultima = idsDasSessoes().flatMap(s=>Object.values(SEATS_CACHE[s]||{})).filter(d=> d && d.alunoId===id && Vendas.vendida(d)).pop() || {};
  return { nome: a.responsavel || ultima.nome || '', telefone: a.telefone || ultima.telefone || '', email: a.email || ultima.email || '' };
}

/* ----- Campo "Aluno" usado ao abrir uma cadeira ----- */
function montarCampoAluno(box, { alunoId, alunoNome, ignorar, aoEscolher }){
  let id = alunoId || '';
  const desenhar = ()=>{
    const ctx = contextoVenda(ignorar);
    if(id){
      const existe = !!ALUNOS[id], s = existe ? ctx.saldo(id) : 0;
      const avisos = !existe ? ['não está mais no cadastro'] : [s <= 0 ? 'sem saldo' : '', ctx.danca(id) ? '' : 'não consta nesta sessão'].filter(Boolean);
      box.innerHTML = `<div class="va-chip"><span><b>${escapeHtml(existe ? ALUNOS[id].nome : (alunoNome||'Aluno'))}</b><small>${existe ? escapeHtml(nomesTurmas(id))+' · saldo antes deste ingresso: '+s : ''}</small>${avisos.length?`<small class="al-aviso">⚠️ ${avisos.join(' e ')}</small>`:''}</span><button type="button" class="btn ghost tiny" data-tirar>Trocar</button></div>`;
      box.querySelector('[data-tirar]').addEventListener('click', ()=>{ id = ''; desenhar(); box.querySelector('input').focus(); });
      return;
    }
    if(!Object.keys(ALUNOS).length){ box.innerHTML = '<p class="note">Nenhum aluno cadastrado. Cadastre na aba Alunos.</p>'; return; }
    box.innerHTML = `<input type="text" class="va-campo" autocomplete="off" placeholder="Clique para ver a lista ou digite o nome…" aria-label="Aluno a quem pertence o ingresso"/><div class="va-lista" hidden></div>`;
    const input = box.querySelector('input'), lista = box.querySelector('.va-lista');
    const listar = ()=>{
      const ctx = contextoVenda(ignorar), todos = buscarAlunos(input.value);
      // Sem busca, quem dança nesta sessão vem primeiro.
      const ordem = input.value.trim() ? todos : todos.filter(ctx.danca).concat(todos.filter(x=>!ctx.danca(x)));
      lista.hidden = false;
      lista.innerHTML = ordem.map(x=>linhaBusca(x, ctx)).join('') || '<p class="note">Nenhum aluno com esse nome.</p>';
    };
    input.addEventListener('focus', listar);
    input.addEventListener('input', listar);
    lista.addEventListener('click', e=>{
      const b = e.target.closest('[data-escolher]');
      if(!b) return;
      id = b.dataset.escolher; desenhar();
      if(aoEscolher) aoEscolher(id);
    });
  };
  desenhar();
  return { valor: ()=> ({ alunoId:id, alunoNome: id ? (ALUNOS[id] ? ALUNOS[id].nome : alunoNome||'') : '' }) };
}
function preencherContato(overlay, seletores, id){
  const c = contatoDoAluno(id);
  Object.entries(seletores).forEach(([campo, sel])=>{ const el = overlay.querySelector(sel); if(el && !el.value.trim()) el.value = c[campo]; });
}

/* ----- Campo "Alunos" ao alterar vários assentos: um ou mais, com os ingressos divididos ----- */
function montarCampoAlunos(box, { cadeiras, ignorar, aoEscolher }){
  let ids = [], donos = [];
  const map = computeSeatNumberMap().map;
  const repartir = ()=>{ donos = ids.length ? Vendas.distribuir(cadeiras, ids, contextoVenda(ignorar)) : []; };
  box.innerHTML = `<div data-parte="chips"></div><input type="text" class="va-campo" autocomplete="off" placeholder="Clique para ver a lista ou digite o nome…" aria-label="Alunos a quem pertencem os ingressos"/><div class="va-lista" hidden></div><div data-parte="divisao"></div>`;
  const input = box.querySelector('input'), lista = box.querySelector('.va-lista');
  const chips = box.querySelector('[data-parte=chips]'), divisao = box.querySelector('[data-parte=divisao]');
  const avisar = ()=>{
    const ctx = contextoVenda(ignorar), el = divisao.querySelector('[data-avisos]');
    if(!el) return;
    el.innerHTML = ids.flatMap(id=>{
      const n = donos.filter(d=>d===id).length, a = [];
      if(n > ctx.saldo(id)) a.push(`passa do saldo em ${n-Math.max(0,ctx.saldo(id))} (cortesia não conta)`);
      if(n && !ctx.danca(id)) a.push('não consta nesta sessão');
      return a.map(t=>`<small class="al-aviso">⚠️ ${escapeHtml(ALUNOS[id].nome)} ${t}</small>`);
    }).join('');
  };
  const desenhar = ()=>{
    const ctx = contextoVenda(ignorar), irmaos = ids.length ? Vendas.irmaos(ids, ALUNOS).slice(0,6) : [];
    chips.innerHTML = ids.map(id=>`<div class="va-chip"><span><b>${escapeHtml(ALUNOS[id].nome)}</b><small>${escapeHtml(nomesTurmas(id))} · saldo ${ctx.saldo(id)}</small></span><button type="button" class="btn ghost tiny" data-sair="${id}" aria-label="Tirar ${escapeHtml(ALUNOS[id].nome)}">✕</button></div>`).join('')
      + (irmaos.length ? `<p class="note">Mesmo responsável ou telefone: ${irmaos.map(id=>`<button type="button" class="btn ghost tiny" data-juntar="${id}">+ ${escapeHtml(ALUNOS[id].nome)}</button>`).join(' ')}</p>` : '');
    input.placeholder = ids.length ? '+ Adicionar outro aluno…' : 'Clique para ver a lista ou digite o nome…';
    divisao.innerHTML = ids.length > 1 ? `<div class="va-itens" style="margin-top:8px;">${cadeiras.map((c,i)=>`<div class="va-item va-item2"><b>${escapeHtml(seatDisplayLabel(c,map))}</b><select data-dono="${i}" aria-label="Aluno da cadeira ${escapeHtml(seatDisplayLabel(c,map))}">${ids.map(id=>`<option value="${id}" ${id===donos[i]?'selected':''}>${escapeHtml(ALUNOS[id].nome)}</option>`).join('')}</select></div>`).join('')}</div><div data-avisos aria-live="polite"></div>` : ids.length ? '<div data-avisos aria-live="polite"></div>' : '';
    avisar();
  };
  const entrar = id=>{ if(!ids.includes(id)) ids.push(id); input.value = ''; lista.hidden = true; repartir(); desenhar(); if(ids.length===1 && aoEscolher) aoEscolher(id); };
  const listar = ()=>{
    const ctx = contextoVenda(ignorar), achados = buscarAlunos(input.value, ids);
    const ordem = input.value.trim() ? achados : achados.filter(ctx.danca).concat(achados.filter(x=>!ctx.danca(x)));
    lista.hidden = false;
    lista.innerHTML = ordem.map(x=>linhaBusca(x, ctx)).join('') || `<p class="note">${Object.keys(ALUNOS).length ? 'Nenhum aluno com esse nome.' : 'Nenhum aluno cadastrado. Cadastre na aba Alunos.'}</p>`;
  };
  input.addEventListener('focus', listar);
  input.addEventListener('input', listar);
  lista.addEventListener('click', e=>{ const b = e.target.closest('[data-escolher]'); if(b) entrar(b.dataset.escolher); });
  chips.addEventListener('click', e=>{
    const b = e.target.closest('button');
    if(!b) return;
    if(b.dataset.juntar) entrar(b.dataset.juntar);
    else { ids = ids.filter(x=>x!==b.dataset.sair); repartir(); desenhar(); }
  });
  divisao.addEventListener('change', e=>{ if(e.target.dataset.dono !== undefined){ donos[e.target.dataset.dono] = e.target.value; avisar(); } });
  // Dono de cada cadeira, na ordem recebida ('' = nenhum aluno escolhido).
  return { donos: ()=> cadeiras.map((_,i)=> donos[i] || '') };
}

/* ----- Caixa da venda no Painel ----- */
function montarVenda(){
  const area = document.getElementById('vendaAlunoArea');
  if(!area) return;
  if(!currentSessionId){ area.innerHTML = ''; return; }
  area.innerHTML = `<div class="va-caixa">
    <div class="va-topo"><h3>Vender por aluno</h3><button class="btn ghost tiny" id="vaAcompanhar" type="button">Quem falta comprar</button></div>
    <input type="text" class="va-campo" id="vaBusca" autocomplete="off" aria-label="Buscar aluno ou responsável para vender" placeholder="Digite o nome do aluno ou do responsável…"/>
    <div class="va-lista" id="vaResultados" hidden></div>
    <div id="vaVenda" aria-live="polite"></div>
  </div>`;
  const busca = area.querySelector('#vaBusca'), res = area.querySelector('#vaResultados');
  const listar = ()=>{
    const termo = busca.value.trim();
    res.hidden = !termo;
    if(!termo) return;
    const ctx = contextoVenda(), ids = buscarAlunos(termo, vendaAlunos).slice(0,8);
    res.innerHTML = ids.map(id=>linhaBusca(id, ctx)).join('') + `<button type="button" class="va-opcao" data-criar><span>+ Cadastrar <b>${escapeHtml(termo)}</b> e vender</span></button>`;
  };
  busca.addEventListener('input', listar);
  busca.addEventListener('keydown', e=>{ if(e.key==='Enter'){ const b = res.querySelector('[data-escolher]'); if(!res.hidden && b) b.click(); } });
  res.addEventListener('click', async e=>{
    const b = e.target.closest('button');
    if(!b) return;
    let id = b.dataset.escolher;
    if(!id){
      id = uid('a');
      const aluno = { nome:busca.value.trim(), sessoes:{ [currentSessionId]:{ v:true, com:'', at:Date.now(), by:currentUser.email } } };
      if(!await gravarAlunos({ ['alunos/'+id]: aluno })) return;
      ALUNOS[id] = aluno;
    }
    busca.value = ''; res.hidden = true;
    entrarNaVenda(id);
  });
  area.querySelector('#vaAcompanhar').addEventListener('click', abrirAcompanhamento);
  area.querySelector('#vaVenda').addEventListener('click', e=>{
    const b = e.target.closest('button');
    if(!b) return;
    if(b.dataset.juntar) entrarNaVenda(b.dataset.juntar);
    else if(b.dataset.sair){ vendaAlunos = vendaAlunos.filter(x=>x!==b.dataset.sair); if(!vendaAlunos.length) cancelarVenda(); else desenharVenda(); }
    else if(b.id==='vaCancelar') cancelarVenda();
    else if(b.id==='vaVender') abrirFinalizacao();
  });
  desenharVenda();
}
function entrarNaVenda(id){
  if(!vendaAlunos.includes(id)) vendaAlunos.push(id);
  if(selectionMode){ selectionMode = false; selectedSeats.clear(); renderPainel(); }
  else desenharVenda();
}
function cancelarVenda(){ vendaAlunos = []; selectedSeats.clear(); renderPainel(); }
function desenharVenda(){
  const box = document.getElementById('vaVenda');
  if(!box || currentTab !== 'painel') return;
  vendaAlunos = vendaAlunos.filter(id=>ALUNOS[id]);
  if(!vendaAlunos.length){ box.innerHTML = ''; return; }
  const ctx = contextoVenda(), n = selectedSeats.size, map = computeSeatNumberMap().map;
  const saldoTotal = vendaAlunos.reduce((s,id)=> s + Math.max(0, ctx.saldo(id)), 0);
  const sugeridos = Vendas.irmaos(vendaAlunos, ALUNOS).slice(0,6);
  box.innerHTML = `${vendaAlunos.map(id=>`<div class="va-chip"><span><b>${escapeHtml(ALUNOS[id].nome)}</b><small>${escapeHtml(nomesTurmas(id))} · já comprou ${limitePorAluno()-ctx.saldo(id)} de ${limitePorAluno()}</small>${ctx.danca(id)?'':'<small class="al-aviso">⚠️ não consta nesta sessão</small>'}</span><span class="va-saldo ${ctx.saldo(id)>0?'':'al-aviso'}">saldo ${ctx.saldo(id)}</span><button type="button" class="btn ghost tiny" data-sair="${id}" aria-label="Tirar ${escapeHtml(ALUNOS[id].nome)} da venda">✕</button></div>`).join('')}
    ${sugeridos.length?`<p class="note">Mesmo responsável ou telefone: ${sugeridos.map(id=>`<button type="button" class="btn ghost tiny" data-juntar="${id}">+ ${escapeHtml(ALUNOS[id].nome)}</button>`).join(' ')}</p>`:''}
    <div class="va-rodape"><span>${n ? `<b>${n}</b> ${n===1?'cadeira':'cadeiras'}: ${escapeHtml(Array.from(selectedSeats).map(s=>seatDisplayLabel(s,map)).join(', '))}` : 'Agora clique nas cadeiras no mapa.'}${n>saldoTotal?`<small class="al-aviso">⚠️ passa do saldo em ${n-saldoTotal}</small>`:''}</span>
    <span class="va-botoes"><button type="button" class="btn ghost tiny" id="vaCancelar">Cancelar</button>${n?`<button type="button" class="btn gold" id="vaVender">Vender ${n} ${n===1?'ingresso':'ingressos'}</button>`:''}</span></div>`;
}
// Clique numa cadeira do mapa durante a venda.
function clicarCadeiraNaVenda(id, el){
  if(selectedSeats.has(id)){ selectedSeats.delete(id); el.classList.remove('selected'); }
  else {
    const st = effectiveSeatStatus(SEATS_CACHE[currentSessionId]||{}, id);
    if(st !== 'livre'){
      showToast(st==='aluno' ? 'Reservada para alunos. Para vender, cancele, clique nela e use Liberar para venda' : 'Esta cadeira não está livre');
      return;
    }
    selectedSeats.add(id); el.classList.add('selected');
  }
  desenharVenda();
}
// Tira da seleção as cadeiras que deixaram de estar livres.
function conferirSelecaoDaVenda(seats){
  if(!vendaAlunos.length) return;
  const map = computeSeatNumberMap().map;
  const perdidas = Array.from(selectedSeats).filter(id=> effectiveSeatStatus(seats, id) !== 'livre');
  if(!perdidas.length) return;
  perdidas.forEach(id=>selectedSeats.delete(id));
  showToast('Acabou de ser ocupada: '+perdidas.map(id=>seatDisplayLabel(id,map)).join(', '));
}

/* ----- Gravação ----- */
// Grava várias cadeiras de uma vez (todas ou nenhuma), se nenhuma mudou desde que foi escolhida.
async function gravarCadeiras(sessionId, novas, antes){
  try{
    const ids = Object.keys(novas);
    const vendendo = ids.filter(id=> Vendas.vendida(novas[id]) && !Vendas.vendida(antes[id]));
    if(vendendo.length && !await exigirNumeracaoTravada()) return false;
    const agora = await Promise.all(ids.map(id=> db.ref('seats/'+sessionId+'/'+id).once('value')));
    const mudaram = ids.filter((id,i)=> Vendas.mudou(antes[id], agora[i].val()));
    if(mudaram.length){
      showToast('Não gravei: '+mudaram.map(id=>seatDisplayLabel(id)).join(', ')+' mudou em outro aparelho. Confira e tente de novo');
      return false;
    }
    vendendo.forEach(id=>{ novas[id].codigo = Numeracao.novoCodigo(); });
    await garantirNumeros(ids.filter(id=> (novas[id] ? novas[id].status : defaultStatusFor(id)) !== 'aluno'));
    const reativadas = {};
    ids.filter(isGlobalUnavailable).forEach(id=>{ reativadas['config/globalUnavailable/'+id] = null; });
    await db.ref().update(Object.assign(reativadas, ...ids.map(id=>seatUpdates(sessionId, id, novas[id]))));
    SEATS_CACHE[sessionId] = SEATS_CACHE[sessionId] || {};
    ids.forEach(id=>{ delete CONFIG.globalUnavailable[id]; });
    ids.forEach(id=>{ if(novas[id]===null) delete SEATS_CACHE[sessionId][id]; else SEATS_CACHE[sessionId][id] = novas[id]; });
    const at = Date.now(), by = currentUser ? currentUser.email : '?';
    ids.forEach(id=> logHistory(sessionId, id, { status: novas[id] ? novas[id].status : 'livre', nome: (novas[id]||{}).nome || '', at, by }));
    reportCache = {};
    return true;
  }catch(e){
    console.error('Erro ao gravar as cadeiras:', e);
    showToast('Erro ao salvar — nada foi gravado');
    return false;
  }
}

/* ----- Finalizar a venda ----- */
function abrirFinalizacao(){
  const sessionId = currentSessionId, { show, session } = findShowAndSession(sessionId);
  const seats = SEATS_CACHE[sessionId] || {}, map = computeSeatNumberMap().map;
  const cadeiras = Array.from(selectedSeats).sort((a,b)=> (map[a]||0)-(map[b]||0));
  if(!cadeiras.length || !vendaAlunos.length) return;
  const antes = {};
  cadeiras.forEach(id=>{ antes[id] = seats[id] ? Object.assign({}, seats[id]) : null; });
  const donos = Vendas.distribuir(cadeiras, vendaAlunos, contextoVenda());
  const itens = cadeiras.map((seat,i)=>({ seat, alunoId:donos[i], cortesia:false }));
  const preco = id => (CONFIG.prices && CONFIG.prices[id] != null) ? Number(CONFIG.prices[id]) : null;
  const o = abrirJanela(`<h3>Finalizar venda</h3><div class="sub">${escapeHtml(show.name)} — ${escapeHtml(sessionLabel(session))}</div>
    <div class="va-itens">${itens.map((x,i)=>`<div class="va-item"><b>${escapeHtml(seatDisplayLabel(x.seat,map))}</b>${vendaAlunos.length>1
      ? `<select data-dono="${i}" aria-label="Aluno da cadeira ${escapeHtml(seatDisplayLabel(x.seat,map))}">${vendaAlunos.map(id=>`<option value="${id}" ${id===x.alunoId?'selected':''}>${escapeHtml(ALUNOS[id].nome)}</option>`).join('')}</select>`
      : `<span>${escapeHtml(ALUNOS[x.alunoId].nome)}</span>`}<span>${preco(x.seat)==null?'sem preço':moneyBRL(preco(x.seat))}</span><label><input type="checkbox" data-cortesia="${i}"/> cortesia</label></div>`).join('')}</div>
    <div class="va-total" aria-live="polite"><span>Total</span><b id="vfTotal"></b></div>
    <div class="field"><label for="vfNome">Nome do comprador</label><input id="vfNome"/></div>
    <div class="field"><label for="vfTel">Telefone</label><input id="vfTel" type="tel"/></div>
    <div class="field"><label for="vfEmail">E-mail</label><input id="vfEmail" type="email"/></div>
    <div class="field"><label for="vfObs">Observação</label><input id="vfObs" placeholder="Forma de pagamento, combinado, etc."/></div>
    <label class="va-enviar"><input type="checkbox" id="vfEnviar" checked/> Enviar os ingressos por e-mail agora</label>
    <div id="vfAvisos" aria-live="polite"></div>
    <div class="modal-actions" style="justify-content:flex-end;"><button class="btn ghost" type="button" data-fechar>Voltar</button><button class="btn gold" id="vfSalvar" type="button"></button></div>`, 520);
  preencherContato(o, { nome:'#vfNome', telefone:'#vfTel', email:'#vfEmail' }, vendaAlunos[0]);
  let marcados = [];
  const conferir = ()=>{
    marcados = Vendas.foraDaRegra(itens, contextoVenda());
    const autorizou = (o.querySelector('#vfAut')||{}).value || '';
    const total = itens.reduce((s,x)=> s + (x.cortesia ? 0 : preco(x.seat)||0), 0);
    o.querySelector('#vfTotal').textContent = moneyBRL(total);
    const linhas = [];
    vendaAlunos.forEach(id=>{
      const meus = marcados.filter(x=>x.alunoId===id), alem = meus.filter(x=>x.fora.includes('saldo')).length;
      if(alem) linhas.push(`${escapeHtml(ALUNOS[id].nome)} passa do saldo em ${alem}`);
      if(meus.some(x=>x.fora.includes('sessao'))) linhas.push(`${escapeHtml(ALUNOS[id].nome)} não consta nesta sessão`);
    });
    if(itens.some(x=> !x.cortesia && preco(x.seat)==null)) linhas.push('Há cadeira sem preço definido; ela entra como R$ 0,00');
    const fora = marcados.some(x=>x.fora.length);
    o.querySelector('#vfAvisos').innerHTML = !linhas.length ? '' : `<div class="va-alerta">${linhas.map(l=>`<p>⚠️ ${l}</p>`).join('')}${fora?`<div class="field"><label for="vfAut">Autorizado por (opcional)</label><input id="vfAut" value="${escapeHtml(autorizou)}"/></div>`:''}</div>`;
    o.querySelector('#vfSalvar').textContent = fora ? 'Vender mesmo assim' : `Vender ${itens.length} ${itens.length===1?'ingresso':'ingressos'}`;
  };
  o.addEventListener('change', e=>{
    const { dono, cortesia } = e.target.dataset;
    if(dono !== undefined) itens[dono].alunoId = e.target.value;
    else if(cortesia !== undefined) itens[cortesia].cortesia = e.target.checked;
    else return;
    conferir();
  });
  conferir();
  const salvar = o.querySelector('#vfSalvar');
  salvar.addEventListener('click', async ()=>{
    const v = id => (o.querySelector(id) ? o.querySelector(id).value.trim() : '');
    if(!v('#vfNome')){ showToast('Preencha o nome do comprador'); o.querySelector('#vfNome').focus(); return; }
    salvar.disabled = true;
    const novas = {};
    marcados.forEach(x=>{
      novas[x.seat] = Vendas.editar(antes[x.seat], {
        status: x.cortesia ? 'convidado' : 'vendido', nome:v('#vfNome'), telefone:v('#vfTel'), email:v('#vfEmail'), obs:v('#vfObs'),
        alunoId:x.alunoId, alunoNome:ALUNOS[x.alunoId] ? ALUNOS[x.alunoId].nome : '', fora:x.fora, autorizado: x.fora.length ? v('#vfAut') : ''
      });
    });
    if(!await gravarCadeiras(sessionId, novas, antes)){ salvar.disabled = false; return; }
    const email = v('#vfEmail'), enviar = o.querySelector('#vfEnviar').checked, nome = v('#vfNome');
    o.remove();
    vendaAlunos = []; selectedSeats.clear();
    showToast(`${itens.length} ${itens.length===1?'ingresso vendido':'ingressos vendidos'}`);
    renderPainel();
    if(email && enviar) await sendTicketEmail({ seatId:itens[0].seat, show, session, nome, email, status:novas[itens[0].seat].status });
  });
}

/* ----- Quem falta comprar e vendas fora da regra ----- */
function abrirAcompanhamento(){
  const { show, session } = findShowAndSession(currentSessionId), ctx = contextoVenda();
  const faltam = Vendas.faltam(currentSessionId, ALUNOS, SEATS_CACHE, ctx);
  const grupos = {};
  faltam.forEach(id=>{
    const t = Alunos.turmasDo(ALUNOS[id]).filter(x=>TURMAS[x]);
    const nome = t.length ? TURMAS[t.find(x=>(TURMAS[x].sessoes||{})[currentSessionId]) || t[0]].nome : 'Sem turma';
    (grupos[nome] = grupos[nome] || []).push(ALUNOS[id].nome);
  });
  const ordem = Object.keys(grupos).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  ordem.forEach(g=>grupos[g].sort((a,b)=>a.localeCompare(b,'pt-BR')));
  const map = computeSeatNumberMap().map;
  const fora = Object.entries(SEATS_CACHE[currentSessionId]||{}).filter(([,d])=> d && d.fora && Vendas.vendida(d));
  const o = abrirJanela(`<h3>Quem falta comprar</h3><div class="sub">${escapeHtml(show.name)} — ${escapeHtml(sessionLabel(session))}</div>
    ${faltam.length ? ordem.map((g,i)=>`<div class="va-grupo"><div class="va-topo"><b>${escapeHtml(g)} (${grupos[g].length})</b><button type="button" class="btn ghost tiny" data-copiar="${i}">Copiar nomes</button></div><p>${escapeHtml(grupos[g].join(', '))}</p></div>`).join('') : '<p class="note">Todos os alunos marcados nesta sessão já compraram, ou não há alunos marcados nela.</p>'}
    <h3 style="margin-top:18px;">Vendas fora da regra (${fora.length})</h3>
    ${fora.length ? `<div class="found-list">${fora.map(([id,d])=>`<div class="found-item"><span><b>${escapeHtml(seatDisplayLabel(id,map))}</b> — ${escapeHtml(d.alunoNome||'')}<br/><small>${d.fora.map(f=> f==='saldo'?'além do saldo':'não consta na sessão').join(' e ')}${d.autorizado?' · autorizado por '+escapeHtml(d.autorizado):''}</small></span></div>`).join('')}</div>` : '<p class="note">Nenhuma nesta sessão.</p>'}
    <div class="modal-actions" style="justify-content:flex-end;"><button class="btn ghost" type="button" data-fechar>Fechar</button></div>`, 520);
  o.addEventListener('click', async e=>{
    const b = e.target.closest('[data-copiar]');
    if(!b) return;
    const g = ordem[+b.dataset.copiar];
    try{ await navigator.clipboard.writeText(`${g}: ainda não compraram para ${show.name} (${sessionLabel(session)})\n`+grupos[g].map(n=>'- '+n).join('\n')); showToast('Nomes copiados'); }
    catch(err){ showToast('Não consegui copiar; selecione os nomes e copie'); }
  });
}
