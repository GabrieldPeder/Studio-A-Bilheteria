/* ---------- Sala única: cadeiras de aluno, fora de uso e numeração travada ---------- */
let salaModo = 'aluno';
let salaPronta = null;

function numeracaoTravada(){ return !!(CONFIG && CONFIG.numeracao && CONFIG.numeracao.mapa); }
function todasAsCadeiras(){
  return ROOM_LAYOUT.flatMap(f=> Array.from({length:f.left+f.center+f.right}, (_,i)=> f.row+(i+1)));
}
async function recarregarVendas(){
  await Promise.all(idsDasSessoes().map(async id=>{ SEATS_CACHE[id] = (await db.ref('seats/'+id).once('value')).val() || {}; }));
}
// Vendas de uma cadeira em todas as sessões: [{sessao, nome}]
function vendasDaCadeira(id){
  return (CONFIG.shows||[]).flatMap(show=>(show.sessions||[]).map(se=>({ show, se, d:(SEATS_CACHE[se.id]||{})[id] })))
    .filter(x=>Vendas.vendida(x.d)).map(x=>({ sessao:x.show.name+' '+sessionLabel(x.se), nome:x.d.nome||'sem nome' }));
}
function confirmarTirarVendidas(vendas){
  if(!vendas.length) return true;
  const linhas = vendas.slice(0,6).map(v=>`• ${v.cadeira}: vendida para ${v.nome}${v.sessao?' ('+v.sessao+')':''}`).join('\n');
  return confirm(`Atenção: ${vendas.length===1?'esta cadeira já está vendida':vendas.length+' ingressos já vendidos serão afetados'}.\n\n${linhas}${vendas.length>6?`\n… e mais ${vendas.length-6}`:''}\n\nQuem comprou vai chegar com ingresso. Tem certeza?`);
}

async function travarNumeracao(){
  await recarregarVendas();
  const base = Numeracao.montar(ROOM_LAYOUT, id=> effectiveSeatStatus({}, id));
  // Cadeiras de aluno liberadas só em alguma sessão também precisam de número: vão para o fim.
  const soltas = todasAsCadeiras().filter(id=> base.mapa[id]==null && idsDasSessoes().some(s=>{ const d = SEATS_CACHE[s][id]; return d && (d.status==='livre' || Vendas.vendida(d)); }));
  const nova = Numeracao.acrescentar(Object.assign(base, { travadaEm:Date.now() }), soltas);
  const r = await db.ref('config/numeracao').transaction(atual=> atual || nova);
  CONFIG.numeracao = r.snapshot.val();
}
// Antes de vender: a numeração precisa estar travada, senão uma mudança na sala trocaria os números.
async function exigirNumeracaoTravada(){
  if(numeracaoTravada()) return true;
  const { total } = computeSeatNumberMap();
  if(!confirm(`A numeração das cadeiras ainda não foi travada.\n\nTravar agora, de 1 a ${total}, e continuar a venda?\n\nDepois disso os números não mudam mais. Se a sala ainda não está pronta (cadeiras de aluno, quebradas ou com visão ruim), cancele e ajuste em Configurações.`)) return false;
  await travarNumeracao();
  return true;
}
// Cadeira que passa a ser vendida e ainda não tem número recebe o próximo.
async function garantirNumeros(ids){
  if(!numeracaoTravada() || ids.every(id=> CONFIG.numeracao.mapa[id] != null)) return;
  const r = await db.ref('config/numeracao').transaction(atual=> atual ? Numeracao.acrescentar(atual, ids) : atual);
  const novos = ids.filter(id=> CONFIG.numeracao.mapa[id] == null);
  if(r.snapshot.val()) CONFIG.numeracao = r.snapshot.val();
  showToast('Etiqueta nova: '+novos.map(id=>seatDisplayLabel(id)).join(', '));
}

// No Painel: cadeiras liberadas só nesta sessão, com a numeração ainda aberta, ficam sem número.
function cadeirasSemNumero(seats){
  const { map } = computeSeatNumberMap();
  return todasAsCadeiras().filter(id=> map[id]==null && !['aluno','indisponivel'].includes(effectiveSeatStatus(seats, id)));
}
function avisarSemNumero(seats){
  const box = document.getElementById('semNumeroArea');
  if(!box) return;
  const n = cadeirasSemNumero(seats).length;
  box.innerHTML = !n ? '' : `<div class="sala-num" style="margin:12px 0;"><div><b>${n} ${n===1?'cadeira está':'cadeiras estão'} sem número</b><small>${n===1?'Foi liberada':'Foram liberadas'} só nesta sessão. Para numerar igual às etiquetas, use este mapa em toda a sala.</small></div><button class="btn gold tiny" type="button">Usar este mapa na sala</button></div>`;
  if(n) box.querySelector('button').addEventListener('click', ()=> numeracaoTravada()
    ? garantirNumeros(cadeirasSemNumero(seats)).then(renderPainel) : copiarSalaDaSessao(currentSessionId));
}

/* ----- Editor em Configurações ----- */
function renderSala(){
  const area = document.getElementById('salaArea');
  if(!area) return;
  const travada = numeracaoTravada(), { total } = computeSeatNumberMap();
  const modos = [['aluno','Reservada para aluno'],['livre','À venda'],['indisponivel','Fora de uso (quebrada ou visão ruim)']];
  area.innerHTML = `<div class="sala-num ${travada?'travada':''}"><div><b>${travada?'🔒 Numeração travada':'🔓 Numeração aberta'}: 1 a ${total}</b>
      <small>${travada ? `Travada em ${new Date(CONFIG.numeracao.travadaEm).toLocaleDateString('pt-BR')}. Mudar uma cadeira não altera o número das outras.` : 'Os números ainda mudam conforme você marca as cadeiras. Trave antes de colar as etiquetas e vender.'}</small></div>
      <button class="btn ${travada?'ghost tiny':'gold'}" id="btnTravar" type="button">${travada?'Destravar…':'Travar numeração'}</button></div>
    <p class="note">Escolha um tipo e clique nas cadeiras. Vale para todas as sessões de todos os espetáculos.</p>
    <div class="sala-modos" role="group" aria-label="Tipo de cadeira">${modos.map(([m,r])=>`<button type="button" class="btn tiny ${salaModo===m?'gold':'ghost'}" data-modo="${m}" aria-pressed="${salaModo===m}">${r}</button>`).join('')}</div>
    <div id="salaMapa">${renderSeatMap({}, false)}</div>
    ${!travada && idsDasSessoes().length ? `<div class="row" style="margin-top:12px;"><div class="field"><label for="salaCopiar">Copiar o mapa de uma sessão</label><select id="salaCopiar">${CONFIG.shows.flatMap(s=>(s.sessions||[]).map(se=>`<option value="${se.id}">${escapeHtml(s.name)} — ${escapeHtml(sessionLabel(se))}</option>`)).join('')}</select></div><button class="btn ghost" id="btnSalaCopiar" type="button" style="align-self:flex-end;">Usar como mapa da sala</button></div>` : ''}`;
  fitSeatmap(area.querySelector('#salaMapa'));
  area.querySelector('.sala-modos').addEventListener('click', e=>{ const b = e.target.closest('[data-modo]'); if(b){ salaModo = b.dataset.modo; renderSala(); } });
  area.querySelector('#salaMapa').addEventListener('click', e=>{ const el = e.target.closest('[data-seat]'); if(el) mudarCadeiraDaSala(el.dataset.seat, salaModo); });
  area.querySelector('#btnTravar').addEventListener('click', async ()=>{
    try{
      if(!travada){
        if(!confirm(`Travar a numeração de 1 a ${total}?\n\nA partir daqui os números não mudam mais. Cole as etiquetas seguindo este mapa.`)) return;
        await travarNumeracao(); showToast('Numeração travada');
      } else {
        await recarregarVendas();
        const n = idsDasSessoes().reduce((s,id)=> s + Object.values(SEATS_CACHE[id]).filter(Vendas.vendida).length, 0);
        if(!confirm(n ? `NÃO destrave com ingressos vendidos.\n\n${n} ingresso(s) já têm número de cadeira. Se você destravar e mudar a sala, esses números deixam de bater com as etiquetas.\n\nDestravar mesmo assim?` : 'Destravar a numeração? Os números voltam a mudar conforme você marca as cadeiras.')) return;
        await db.ref('config/numeracao').remove(); delete CONFIG.numeracao;
      }
      renderConfig();
    }catch(e){ console.error('Erro na numeração:', e); showToast('Erro ao mudar a numeração — nada foi alterado'); }
  });
  const copiar = area.querySelector('#btnSalaCopiar');
  if(copiar) copiar.addEventListener('click', ()=> copiarSalaDaSessao(area.querySelector('#salaCopiar').value));
}
// O que gravar em config/sala para a cadeira ter esse tipo (null = já é a regra do layout).
function marcaDaSala(id, tipo){ return tipo === regraDoLayout(id) ? null : (tipo === 'livre' ? 'venda' : 'aluno'); }
// Marcações soltas (sem venda) de uma cadeira nas sessões; saem para a sessão seguir a sala.
function limparMarcasSoltas(updates, id, sessoes){
  sessoes.forEach(s=>{
    const d = (SEATS_CACHE[s]||{})[id];
    if(d && !Vendas.vendida(d)) Object.assign(updates, seatUpdates(s, id, null));
  });
}
async function gravarSala(updates){
  try{ await db.ref().update(updates); }
  catch(e){ console.error('Erro ao gravar a sala:', e); showToast('Erro ao salvar a sala — nada foi alterado'); return false; }
  Object.entries(updates).forEach(([k,v])=>{
    const [no, campo, id] = k.split('/');
    if(no === 'config'){ CONFIG[campo] = CONFIG[campo] || {}; if(v===null) delete CONFIG[campo][id]; else CONFIG[campo][id] = v; }
    else if(no === 'seats' && SEATS_CACHE[campo] && v===null) delete SEATS_CACHE[campo][id];
  });
  reportCache = {};
  return true;
}
async function mudarCadeiraDaSala(id, tipo){
  if(effectiveSeatStatus({}, id) === tipo) return;
  try{ await salaPronta; }catch(e){ showToast('Não consegui conferir as vendas. Recarregue a página'); return; }
  if(tipo !== 'livre' && !confirmarTirarVendidas(vendasDaCadeira(id).map(v=>Object.assign(v, { cadeira:seatDisplayLabel(id) })))) return;
  const updates = { ['config/globalUnavailable/'+id]: tipo==='indisponivel' ? true : null };
  if(tipo !== 'indisponivel') updates['config/sala/'+id] = marcaDaSala(id, tipo);
  limparMarcasSoltas(updates, id, idsDasSessoes());
  if(!await gravarSala(updates)) return;
  if(tipo === 'livre') await garantirNumeros([id]);
  renderSala(); updateRoomLayoutTotalDisplay();
}
async function copiarSalaDaSessao(sessionId){
  if(!confirm('Usar as cadeiras de aluno e as cadeiras à venda dessa sessão como o mapa de toda a sala?')) return;
  try{ await recarregarVendas(); }catch(e){ showToast('Não consegui ler a sessão'); return; }
  const seats = SEATS_CACHE[sessionId] || {}, updates = {};
  todasAsCadeiras().forEach(id=>{
    if(isGlobalUnavailable(id)) return;
    updates['config/sala/'+id] = marcaDaSala(id, effectiveSeatStatus(seats, id)==='aluno' ? 'aluno' : 'livre');
    limparMarcasSoltas(updates, id, [sessionId]);
  });
  if(await gravarSala(updates)){ showToast('Mapa da sala atualizado'); if(currentTab==='painel') renderPainel(); else renderConfig(); }
}

/* ---------- Aviso de versão nova ---------- */
async function conferirVersao(){
  try{
    const r = await fetch('versao.json?t='+Date.now(), { cache:'no-store' });
    if(!r.ok) return;
    const { versao } = await r.json();
    if(!versao || versao === window.APP_VERSAO || document.getElementById('avisoVersao')) return;
    const b = document.createElement('div');
    b.id = 'avisoVersao'; b.className = 'aviso-versao'; b.setAttribute('role', 'alert');
    b.innerHTML = '<span>O site foi atualizado. Termine o que está fazendo e atualize a página.</span><button type="button" class="btn gold tiny">Atualizar</button>';
    b.querySelector('button').addEventListener('click', ()=> location.reload());
    document.body.prepend(b);
  }catch(e){ /* sem internet: tenta na próxima */ }
}
