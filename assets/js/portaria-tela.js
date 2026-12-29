/* ---------- Aba Check-in: portaria ---------- */
let ptSessao = null;        // sessão escolhida na porta
let ptRef = null;           // [ref, callback] da sessão ao vivo
let ptCarregou = false;
let ptConexao = null;
let ptOnline = true;
let ptCamera = null;        // {stream, laco, detector}
let ptAudio = null;
let ptTelaAcesa = null;
let ptFechar = null;        // temporizador do resultado verde
let ptUltimoQr = '', ptUltimoQrEm = 0;
const ptRegistro = [];
const PT_CHAVE = 'studioa-portaria-pendentes';

function pararPortaria(){
  pararCamera();
  if(ptRef){ ptRef[0].off('value', ptRef[1]); ptRef = null; }
  if(ptConexao){ ptConexao[0].off('value', ptConexao[1]); ptConexao = null; }
  ptCarregou = false;
  fecharResultado();
}
function ptSessoes(){
  return (CONFIG.shows||[]).flatMap(show=>(show.sessions||[]).map(se=>Object.assign({ show:show.name }, se)));
}

/* ----- Entradas ainda não confirmadas pelo Firebase (sobrevivem a fechar a página) ----- */
function ptPendentes(){ try{ return JSON.parse(localStorage.getItem(PT_CHAVE)) || {}; }catch(e){ return {}; } }
function ptGuardar(p){ try{ localStorage.setItem(PT_CHAVE, JSON.stringify(p)); }catch(e){ /* sem armazenamento: vale só a memória */ } }
function ptGravar(sessao, ids, entrou){
  const updates = {}, em = entrou ? Date.now() : null, p = ptPendentes();
  ids.forEach(id=>{
    updates[`seats/${sessao}/${id}/checkin`] = entrou;
    updates[`seats/${sessao}/${id}/checkinAt`] = em;
    p[sessao+'/'+id] = { entrou, em };
    const d = (SEATS_CACHE[sessao]||{})[id];
    if(d){ d.checkin = entrou; d.checkinAt = em; }
  });
  ptGuardar(p);
  // Não espera: sem internet o Firebase guarda e envia depois, e a fila continua andando.
  db.ref().update(updates).then(()=>{
    const q = ptPendentes();
    ids.forEach(id=>{ const x = q[sessao+'/'+id]; if(x && x.em === em && x.entrou === entrou) delete q[sessao+'/'+id]; });
    ptGuardar(q); ptDesenharTopo();
  }).catch(e=>{
    console.error('Entrada recusada pelo Firebase:', e);
    const q = ptPendentes();
    ids.forEach(id=> delete q[sessao+'/'+id]);
    ptGuardar(q);
    ptResultado('ruim', 'Entrada não gravada', '<p>O sistema recusou. Saia, entre de novo com a conta da equipe e leia outra vez.</p>');
  });
  ptDesenharTopo();
}
// Ao abrir: reenvia o que ficou para trás, só de cadeiras que continuam vendidas.
function ptReenviar(sessao){
  const p = ptPendentes(), updates = {}, chaves = Object.keys(p).filter(k=> k.startsWith(sessao+'/'));
  chaves.forEach(k=>{
    const id = k.slice(sessao.length+1), d = (SEATS_CACHE[sessao]||{})[id];
    if(!Vendas.vendida(d)){ delete p[k]; return; }
    updates[`seats/${k}/checkin`] = p[k].entrou; updates[`seats/${k}/checkinAt`] = p[k].em;
  });
  ptGuardar(p);
  if(!Object.keys(updates).length) return;
  db.ref().update(updates).then(()=>{ const q = ptPendentes(); chaves.forEach(k=> delete q[k]); ptGuardar(q); ptDesenharTopo(); })
    .catch(e=> console.error('Erro ao reenviar entradas:', e));
}

/* ----- Tela ----- */
function renderCheckin(){
  pararPortaria();
  if(!currentUser){ renderLoginScreen(); return; }
  detachLiveSeats();
  const sessoes = ptSessoes(), content = document.getElementById('content');
  if(!sessoes.length){ content.innerHTML = '<div class="panel"><h2>Portaria</h2><div class="empty">Cadastre uma sessão em Configurações.</div></div>'; return; }
  if(!sessoes.some(s=>s.id===ptSessao)) ptSessao = Portaria.sessaoDeAgora(sessoes, Date.now());
  content.innerHTML = `<div class="panel pt">
    <div class="field"><label for="ptSessao">Sessão desta porta</label><select id="ptSessao">${sessoes.map(s=>`<option value="${s.id}" ${s.id===ptSessao?'selected':''}>${escapeHtml(s.show)} — ${escapeHtml(sessionLabel(s))}</option>`).join('')}</select></div>
    <div id="ptTopo" class="pt-topo"></div>
    <button class="btn gold pt-grande" id="ptLigar" type="button">📷 Ler ingressos</button>
    <div id="ptCena" class="pt-cena" hidden><video id="ptVideo" playsinline muted></video><div class="pt-mira" aria-hidden="true"></div>
      <div class="pt-controles"><button class="btn ghost" id="ptLuz" type="button" hidden>🔦 Luz</button><button class="btn ghost" id="ptDesligar" type="button">Parar câmera</button></div></div>
    <div class="field pt-busca"><label for="ptBusca">Sem QR? Nome do comprador, do aluno ou código</label><input id="ptBusca" autocomplete="off" placeholder="Ex: Marta ou K7QM-2XPD"/></div>
    <div id="ptAchados" class="va-lista" hidden></div>
    <div id="ptRegistro"></div>
  </div>`;
  const $ = id=>document.getElementById(id);
  $('ptSessao').addEventListener('change', e=>{ ptSessao = e.target.value; renderCheckin(); });
  $('ptLigar').addEventListener('click', ligarCamera);
  $('ptDesligar').addEventListener('click', pararCamera);
  $('ptLuz').addEventListener('click', alternarLuz);
  $('ptBusca').addEventListener('input', ptBuscar);
  $('ptBusca').addEventListener('keydown', e=>{
    if(e.key !== 'Enter') return;
    // Um resultado só: abre. Sem nenhum: tenta como código (um nome de 8 letras também parece código).
    const achados = $('ptAchados').querySelectorAll('button');
    if(achados.length === 1) achados[0].click();
    else if(!achados.length && Numeracao.lerIngresso(e.target.value)){ prepararSom(); portariaLer(e.target.value, true); }
  });
  $('ptAchados').addEventListener('click', e=>{
    const b = e.target.closest('button');
    if(!b) return;
    prepararSom();
    if(b.dataset.codigo){ portariaLer(b.dataset.codigo, true); return; }
    const seats = SEATS_CACHE[ptSessao]||{}, grupo = Portaria.familia(b.dataset.cadeira, seats);
    mostrarFamilia({ cadeira:b.dataset.cadeira, grupo, faltam:grupo.filter(id=>!seats[id].checkin) }, true);
  });
  $('ptRegistro').addEventListener('click', e=>{
    const b = e.target.closest('[data-desfazer]');
    if(!b) return;
    const r = ptRegistro[+b.dataset.desfazer];
    if(!confirm(`Desfazer a entrada de ${r.nome} (${r.cadeiras})?`)) return;
    ptGravar(r.sessao, r.ids, false);
    ptRegistro.splice(+b.dataset.desfazer, 1);
    ptDesenharRegistro();
  });

  const sessao = ptSessao, ref = db.ref('seats/'+sessao);
  const cb = snap=>{
    SEATS_CACHE[sessao] = snap.val() || {};
    if(!ptCarregou){ ptCarregou = true; ptReenviar(sessao); }
    ptDesenharTopo();
  };
  ptRef = [ref, cb];
  ref.on('value', cb, e=>{ console.error('Portaria:', e); $('ptTopo').textContent = 'Não consegui carregar os ingressos. Entre de novo com a conta da equipe.'; });
  const con = db.ref('.info/connected'), conCb = s=>{ ptOnline = !!s.val(); ptDesenharTopo(); };
  ptConexao = [con, conCb]; con.on('value', conCb);
  // As outras sessões servem para dizer de qual dia é um ingresso errado.
  Promise.all(idsDasSessoes().filter(s=>s!==sessao && !SEATS_CACHE[s]).map(async s=>{ SEATS_CACHE[s] = (await db.ref('seats/'+s).once('value')).val() || {}; })).catch(()=>{});
  ptDesenharTopo(); ptDesenharRegistro();
}
function ptDesenharTopo(){
  const box = document.getElementById('ptTopo');
  if(!box || currentTab !== 'checkin') return;
  if(!ptCarregou){ box.innerHTML = '<span>Carregando os ingressos desta sessão…</span>'; return; }
  const v = Object.values(SEATS_CACHE[ptSessao]||{}).filter(Vendas.vendida), dentro = v.filter(d=>d.checkin).length;
  const pend = Object.keys(ptPendentes()).length;
  box.innerHTML = `<div><b>${dentro}</b> de ${v.length} entraram<div class="occupancy-track"><div class="occupancy-fill" style="width:${v.length?(dentro/v.length*100).toFixed(1):0}%"></div></div></div>
    ${!ptOnline ? `<small class="al-aviso">⚠️ Sem internet. Pode continuar lendo${pend?`; ${pend} ${pend===1?'entrada será enviada':'entradas serão enviadas'} depois`:''}. Não feche esta página.</small>` : pend ? `<small>Enviando ${pend}…</small>` : ''}`;
}
function ptDesenharRegistro(){
  const box = document.getElementById('ptRegistro');
  if(!box) return;
  box.innerHTML = ptRegistro.length ? `<h3 class="pt-h">Últimas entradas</h3><div class="found-list">${ptRegistro.slice(0,12).map((r,i)=>`<div class="found-item"><span>${r.hora} — <b>${escapeHtml(r.nome)}</b><br/><small>${escapeHtml(r.cadeiras)}</small></span><button class="btn ghost tiny" type="button" data-desfazer="${i}">Desfazer</button></div>`).join('')}</div>` : '';
}
function ptBuscar(){
  const digitado = document.getElementById('ptBusca').value, t = Alunos.norm(digitado), box = document.getElementById('ptAchados');
  const seats = SEATS_CACHE[ptSessao]||{}, vistos = new Set(), linhas = [];
  box.hidden = t.length < 2;
  if(box.hidden) return;
  const lido = Numeracao.lerIngresso(digitado), codigo = lido && !lido.sessao ? lido.codigo : '';
  const dono = codigo && Object.keys(seats).find(id=> Vendas.vendida(seats[id]) && seats[id].codigo === codigo);
  if(dono) linhas.push(`<button type="button" class="va-opcao" data-codigo="${codigo}"><span><b>${escapeHtml(seats[dono].nome||'Sem nome')}</b><small>${escapeHtml(ptCadeiras([dono]))} · código ${Numeracao.formatar(codigo)}</small></span><span>${seats[dono].checkin?'já entrou':'abrir'}</span></button>`);
  Object.keys(seats).forEach(id=>{
    const d = seats[id];
    if(vistos.has(id) || !Vendas.vendida(d) || !Alunos.norm((d.nome||'')+' '+(d.alunoNome||'')).includes(t)) return;
    const g = Portaria.familia(id, seats); g.forEach(x=>vistos.add(x));
    const dentro = g.filter(x=>seats[x].checkin).length, alunos = [...new Set(g.map(x=>seats[x].alunoNome).filter(Boolean))].join(', ');
    linhas.push(`<button type="button" class="va-opcao" data-cadeira="${id}"><span><b>${escapeHtml(d.nome||'Sem nome')}</b><small>${escapeHtml(ptCadeiras(g))}${alunos?' · aluno: '+escapeHtml(alunos):''}</small></span><span>${dentro} de ${g.length}</span></button>`);
  });
  if(!linhas.length && codigo) linhas.push(`<button type="button" class="va-opcao" data-codigo="${codigo}"><span><b>Conferir o código ${Numeracao.formatar(codigo)}</b><small>Não está nesta sessão. Toque para ver de qual é.</small></span></button>`);
  box.innerHTML = linhas.slice(0,20).join('') || `<p class="note">${/\d/.test(digitado) ? 'Nada encontrado. O código tem 8 letras e números, como K7QM-2XPD.' : 'Ninguém com esse nome nesta sessão.'}</p>`;
}
function ptCadeiras(ids){ const { map } = computeSeatNumberMap(); return ids.map(id=>seatDisplayLabel(id, map)).join(', '); }

/* ----- Resultado em tela cheia ----- */
function fecharResultado(){
  clearTimeout(ptFechar);
  const el = document.getElementById('ptResultado');
  if(el) el.remove();
}
function ptResultado(tom, titulo, html, { some } = {}){
  fecharResultado(); avisarSom(tom);
  const el = document.createElement('div');
  el.id = 'ptResultado'; el.className = 'pt-resultado '+tom;
  el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', titulo);
  el.innerHTML = `<div class="pt-caixa"><div class="pt-icone" aria-hidden="true">${tom==='bom'?'✓':tom==='atencao'?'!':'✕'}</div><h2>${escapeHtml(titulo)}</h2>${html||''}</div>${html && html.includes('data-pt') ? '' : '<p class="pt-toque">Toque para continuar</p>'}`;
  if(!(html && html.includes('data-pt'))) el.addEventListener('click', fecharResultado);
  document.body.appendChild(el);
  if(some) ptFechar = setTimeout(fecharResultado, some);
  return el;
}
function ptEntrar(ids){
  const seats = SEATS_CACHE[ptSessao]||{};
  // Outro celular pode ter registrado enquanto esta tela estava aberta.
  const novos = ids.filter(id=> Vendas.vendida(seats[id]) && !seats[id].checkin);
  if(!novos.length){ ptResultado('atencao', 'Já tinha entrado', '<p>Outro aparelho registrou agora há pouco.</p>'); return; }
  const nome = seats[novos[0]].nome || 'Sem nome', cadeiras = ptCadeiras(novos);
  ptGravar(ptSessao, novos, true);
  ptRegistro.unshift({ sessao:ptSessao, ids:novos, nome, cadeiras, hora:new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) });
  ptDesenharRegistro();
  ptResultado('bom', novos.length===1 ? 'Pode entrar' : `Podem entrar: ${novos.length}`, `<p class="pt-nome">${escapeHtml(nome)}</p><p class="pt-lugares">${escapeHtml(cadeiras)}</p>`, { some:1800 });
}
function mostrarFamilia(r, daBusca){
  const seats = SEATS_CACHE[ptSessao]||{}, d = seats[r.cadeira];
  const hora = x => x.checkinAt ? ' às '+new Date(x.checkinAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) : '';
  if(!r.faltam.length){ ptResultado('atencao', 'Já entrou'+hora(d), `<p class="pt-nome">${escapeHtml(d.nome||'')}</p><p class="pt-lugares">${escapeHtml(ptCadeiras(r.grupo))}</p>`); return; }
  if(!daBusca && r.faltam.length === 1 && r.faltam[0] === r.cadeira){ ptEntrar(r.faltam); return; }
  const jaEntrou = d.checkin ? `<p class="pt-obs">Este ingresso (${escapeHtml(ptCadeiras([r.cadeira]))}) já entrou${hora(d)}. Faltam:</p>` : r.faltam.length < r.grupo.length ? `<p class="pt-obs">${r.grupo.length-r.faltam.length} da família já ${r.grupo.length-r.faltam.length===1?'entrou':'entraram'}. Faltam:</p>` : '';
  const el = ptResultado(d.checkin ? 'atencao' : 'escolha', d.nome || 'Sem nome', `${jaEntrou}
    <div class="pt-lista">${r.faltam.map(id=>`<label><input type="checkbox" value="${id}" checked/><b>${escapeHtml(ptCadeiras([id]))}</b><span>${escapeHtml(seats[id].alunoNome ? 'aluno: '+seats[id].alunoNome : '')}</span></label>`).join('')}</div>
    <button class="pt-acao" type="button" data-pt="entrar"></button><button class="pt-acao fraca" type="button" data-pt="cancelar">Cancelar</button>`);
  const botao = el.querySelector('[data-pt=entrar]');
  const marcados = ()=> Array.from(el.querySelectorAll('input:checked')).map(i=>i.value);
  const contar = ()=>{ const n = marcados().length; botao.disabled = !n; botao.textContent = n===0 ? 'Marque quem chegou' : n===1 ? 'Entrou 1' : `Entraram os ${n}`; };
  el.addEventListener('change', contar); contar();
  botao.addEventListener('click', ()=> ptEntrar(marcados()));
  el.querySelector('[data-pt=cancelar]').addEventListener('click', fecharResultado);
}
function portariaLer(texto, digitado){
  if(!ptCarregou){ showToast('Ainda carregando os ingressos…'); return; }
  const lido = (digitado || /^STUDIOA\|/i.test(texto)) ? Numeracao.lerIngresso(texto) : null;
  const r = Portaria.avaliar(lido, { sessao:ptSessao, seats:SEATS_CACHE, existe:s=>!!findShowAndSession(s) });
  if(r.tipo === 'familia'){ mostrarFamilia(r); return; }
  const lugar = r.cadeira ? seatDisplayLabel(r.cadeira) : '';
  if(r.tipo === 'outra'){
    const f = findShowAndSession(r.sessao);
    ptResultado('ruim', 'Ingresso de outra sessão', `<p>Este é para:</p><p class="pt-lugares">${escapeHtml(f.show.name)}<br/>${escapeHtml(sessionLabel(f.session))}</p>`);
    return;
  }
  const [titulo, texto2] = {
    naoIngresso:['Não é ingresso', 'Este QR code não é do Studio A.'],
    desconhecido:['Código não encontrado', 'Confira as letras ou busque pelo nome.'],
    desconhecida:['Ingresso de outro evento', 'A sessão deste ingresso não existe mais no sistema.'],
    vencido:['Ingresso não vale mais', `O lugar ${lugar} foi liberado e vendido de novo, ou o código foi alterado.`],
    aluno:['Lugar de aluno', `${lugar} é reservado para aluno e não tem ingresso.`],
    livre:['Ingresso não vendido', `O lugar ${lugar} não consta como vendido.`]
  }[r.tipo];
  ptResultado('ruim', titulo, `<p>${escapeHtml(texto2)}</p>`);
}

/* ----- Som e vibração ----- */
function prepararSom(){
  try{ ptAudio = ptAudio || new (window.AudioContext || window.webkitAudioContext)(); if(ptAudio.state==='suspended') ptAudio.resume(); }catch(e){ ptAudio = null; }
}
function avisarSom(tom){
  const notas = { bom:[[880,0,.12]], escolha:[[660,0,.1]], atencao:[[520,0,.13],[520,.2,.13]], ruim:[[190,0,.45]] }[tom];
  if(navigator.vibrate) navigator.vibrate({ bom:80, escolha:50, atencao:[90,80,90], ruim:400 }[tom]);
  if(!ptAudio) return;
  notas.forEach(([hz, em, dura])=>{
    const o = ptAudio.createOscillator(), g = ptAudio.createGain(), t = ptAudio.currentTime+em;
    o.type = tom==='ruim' ? 'square' : 'sine'; o.frequency.value = hz; g.gain.value = .25;
    o.connect(g); g.connect(ptAudio.destination); o.start(t); o.stop(t+dura);
  });
}

/* ----- Câmera ----- */
async function ligarCamera(){
  prepararSom();
  const botao = document.getElementById('ptLigar');
  botao.disabled = true;
  try{
    const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1280 }, height:{ ideal:720 } } });
    if(currentTab !== 'checkin'){ stream.getTracks().forEach(t=>t.stop()); return; }
    const video = document.getElementById('ptVideo');
    video.srcObject = stream;
    let detector = null;
    if('BarcodeDetector' in window){
      try{ if((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats:['qr_code'] }); }catch(e){ /* usa o jsQR */ }
    }
    ptCamera = { stream, detector, laco:0 };
    document.getElementById('ptCena').hidden = false; botao.hidden = true;
    await video.play();
    const trilha = stream.getVideoTracks()[0];
    document.getElementById('ptLuz').hidden = !(trilha.getCapabilities && trilha.getCapabilities().torch);
    try{ ptTelaAcesa = await navigator.wakeLock.request('screen'); }catch(e){ /* a tela pode apagar */ }
    lerQuadros(video, ptCamera);
  }catch(e){
    console.error('Câmera:', e);
    pararCamera();
    showToast('Não consegui abrir a câmera. Verifique a permissão do navegador ou busque pelo nome');
  }finally{ botao.disabled = false; }
}
function pararCamera(){
  if(ptCamera){ clearTimeout(ptCamera.laco); ptCamera.stream.getTracks().forEach(t=>t.stop()); ptCamera = null; }
  if(ptTelaAcesa){ ptTelaAcesa.release().catch(()=>{}); ptTelaAcesa = null; }
  const cena = document.getElementById('ptCena'), botao = document.getElementById('ptLigar');
  if(cena) cena.hidden = true;
  if(botao) botao.hidden = false;
}
async function alternarLuz(){
  if(!ptCamera) return;
  ptCamera.luz = !ptCamera.luz;
  try{ await ptCamera.stream.getVideoTracks()[0].applyConstraints({ advanced:[{ torch:ptCamera.luz }] }); }
  catch(e){ showToast('Este aparelho não deixou ligar a luz'); }
}
function lerQuadros(video, camera){
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently:true });
  const passo = async ()=>{
    if(ptCamera !== camera) return;
    // Com um resultado na tela, espera a pessoa resolver antes de ler outro.
    if(!document.getElementById('ptResultado') && video.readyState >= 2 && video.videoWidth){
      let texto = '';
      try{
        if(camera.detector){ const [c] = await camera.detector.detect(video); texto = c ? c.rawValue : ''; }
        else {
          const escala = Math.min(1, 720/Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth*escala); canvas.height = Math.round(video.videoHeight*escala);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const c = jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data, canvas.width, canvas.height, { inversionAttempts:'dontInvert' });
          texto = c ? c.data : '';
        }
      }catch(e){ if(camera.detector) camera.detector = null; } // leitor do aparelho falhou: usa o jsQR
      if(texto && ptCamera === camera && (texto !== ptUltimoQr || Date.now()-ptUltimoQrEm > 4000)){
        ptUltimoQr = texto; ptUltimoQrEm = Date.now();
        portariaLer(texto);
      } else if(texto) ptUltimoQrEm = Date.now(); // o mesmo QR continua na frente: não repete
    }
    if(ptCamera === camera) camera.laco = setTimeout(passo, 100);
  };
  passo();
}
