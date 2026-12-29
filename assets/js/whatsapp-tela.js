/* ---------- WhatsApp: envio do ingresso e comunicado de venda ---------- */
function dadosDoIngresso(sessionId, ids){
  const { show, session } = findShowAndSession(sessionId), seats = SEATS_CACHE[sessionId]||{}, { map } = computeSeatNumberMap();
  return { show:show.name||'Espetáculo', data:session.date||'', hora:session.time||'', nome:(seats[ids[0]]||{}).nome||'', sessao:sessionId,
    cadeiras: ids.map(id=>({ id, label:seatDisplayLabel(id, map), codigo:seats[id].codigo||'', cortesia:seats[id].status==='convidado' })) };
}
// Botão com os ingressos de todo o grupo do comprador. Sem telefone válido, o WhatsApp pede o contato.
function botaoZapIngresso(sessionId, seatId, classe){
  const seats = SEATS_CACHE[sessionId]||{};
  if(!Vendas.vendida(seats[seatId])) return '';
  const ids = Portaria.familia(seatId, seats), dados = dadosDoIngresso(sessionId, ids);
  const url = new URL('ingresso.html', location.href.split('#')[0]).href+'#'+Zap.codificar(dados);
  const tel = ids.map(id=>seats[id].telefone).find(t=>Zap.telefone(t)) || '';
  const enviado = ids.every(id=>seats[id].zapAt), n = ids.length>1 ? ` (${ids.length} ingressos)` : '';
  return `<a class="btn ${classe}" data-zap="${escapeHtml(ids.join(','))}" data-sessao="${escapeHtml(sessionId)}" target="_blank" rel="noopener" href="${escapeHtml(Zap.link(tel, Zap.mensagemIngresso(dados, url)))}">💬 ${enviado?'Reenviar':'Enviar'} pelo WhatsApp${n}</a>${tel?'':'<small class="al-aviso zap-sem">Sem telefone com DDD: o WhatsApp vai pedir para escolher o contato.</small>'}`;
}
// O sistema não sabe se a mensagem saiu mesmo; marca que a conversa foi aberta.
function marcarZap(e){
  const a = e.target.closest('[data-zap]');
  if(!a) return false;
  const s = a.dataset.sessao, agora = Date.now(), updates = {};
  a.dataset.zap.split(',').forEach(id=>{ if(Vendas.vendida((SEATS_CACHE[s]||{})[id])){ updates[`seats/${s}/${id}/zapAt`] = agora; SEATS_CACHE[s][id].zapAt = agora; } });
  db.ref().update(updates).catch(err=> console.error('Erro ao marcar o envio:', err));
  return true;
}
function abrirVendaConcluida(sessionId, ids){
  const seats = SEATS_CACHE[sessionId]||{}, d = seats[ids[0]], { show, session } = findShowAndSession(sessionId);
  if(!d) return;
  const o = abrirJanela(`<h3>${ids.length===1?'Ingresso vendido':ids.length+' ingressos vendidos'}</h3>
    <div class="sub">${escapeHtml(d.nome||'')} · ${escapeHtml(ids.map(id=>seatDisplayLabel(id)).join(', '))}</div>
    <div class="zap-acoes">${botaoZapIngresso(sessionId, ids[0], 'zap')}
      ${d.email ? `<button class="btn ghost" id="vcEmail" type="button">✉️ Enviar por e-mail</button>` : ''}
      <button class="btn ghost" type="button" data-fechar>Fechar sem enviar</button></div>`, 420);
  o.addEventListener('click', e=>{ if(marcarZap(e)) o.remove(); });
  const email = o.querySelector('#vcEmail');
  if(email) email.addEventListener('click', async ()=>{
    email.disabled = true;
    if(await sendTicketEmail({ seatId:ids[0], show, session, nome:d.nome, email:d.email, status:d.status })) o.remove(); else email.disabled = false;
  });
}

/* ----- Comunicado do dia de venda, por turma ----- */
function abrirComunicado(){
  const sessoes = colunasDeSessao().visiveis;
  if(!sessoes.length || !Object.keys(TURMAS).length){ showToast(sessoes.length ? 'Cadastre as turmas primeiro' : 'Cadastre uma sessão futura em Configurações'); return; }
  let lembrado = {};
  try{ lembrado = JSON.parse(localStorage.getItem('studioa-comunicado')) || {}; }catch(e){ /* sem armazenamento */ }
  const enviados = new Set();
  let escolhidas = [], editado = false;
  const campo = (id, rotulo, attrs)=>`<div class="field"><label for="${id}">${rotulo}</label><input id="${id}" ${attrs}/></div>`;
  const o = abrirJanela(`<h3>Comunicado de venda</h3><div class="sub">Uma mensagem só para todas as turmas escolhidas.</div>
    <div class="field"><label for="cmSessao">Ingressos de qual sessão?</label><select id="cmSessao">${sessoes.map(s=>`<option value="${s.id}">${escapeHtml(s.show)} — ${escapeHtml(s.label)}</option>`).join('')}</select></div>
    <div class="al-colunas">${campo('cmDia','Dia da venda','type="date"')}${campo('cmHora','Horário','placeholder="Ex: das 9h às 17h"')}</div><p class="note al-aviso" id="cmData" aria-live="polite"></p>
    ${campo('cmLocal','Local',`placeholder="Ex: Studio A" value="${escapeHtml(lembrado.local||'')}"`)}
    ${campo('cmObs','Aviso extra (opcional)',`placeholder="Ex: Pagamento em Pix ou dinheiro" value="${escapeHtml(lembrado.obs||'')}"`)}
    <div class="field"><label>Turmas que vão receber</label><div class="al-turmas" id="cmTurmas"></div></div>
    <div class="field"><label for="cmTexto">Mensagem</label><textarea id="cmTexto" rows="12"></textarea><p class="note">Pode editar. Evite emojis: o WhatsApp do computador não os aceita por aqui.</p><button class="btn ghost tiny" id="cmRefazer" type="button" hidden>Refazer a mensagem com os dados acima</button></div>
    <div id="cmEnvios"></div>
    <div class="modal-actions" style="justify-content:flex-end;"><button class="btn ghost" type="button" data-fechar>Fechar</button></div>`, 560);
  const $ = id=> o.querySelector('#'+id), texto = $('cmTexto');
  const sessao = ()=> $('cmSessao').value;
  const nomes = ()=> porNome(TURMAS).filter(([t])=>escolhidas.includes(t)).map(([,x])=>x.nome);
  const conferirData = ()=>{
    const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth()+1).padStart(2,'0')}-${String(h.getDate()).padStart(2,'0')}`;
    const aviso = Zap.conferirDia($('cmDia').value, findShowAndSession(sessao()).session.date, hoje);
    $('cmData').textContent = aviso ? '⚠️ '+aviso : '';
  };
  const escrever = ()=>{
    conferirData();
    if(editado) return;
    const { show, session } = findShowAndSession(sessao());
    texto.value = Zap.comunicado({ show:show.name, data:session.date, hora:session.time, dia:$('cmDia').value, horario:$('cmHora').value.trim(), local:$('cmLocal').value.trim(), obs:$('cmObs').value.trim(), limite:limitePorAluno(), turmas:nomes() });
  };
  const envios = ()=>{
    const linha = (chave, nome, detalhe, href)=>`<div class="found-item"><span><b>${escapeHtml(nome)}</b>${detalhe?`<br/><small>${escapeHtml(detalhe)}</small>`:''}${enviados.has(chave)?'<br/><small class="cm-ok">✓ aberto no WhatsApp</small>':''}</span><span class="cm-botoes"><button class="btn ghost tiny" type="button" data-copiar="${chave}">Copiar</button><a class="btn zap tiny" target="_blank" rel="noopener" data-envio="${chave}" href="${escapeHtml(href)}">WhatsApp</a></span></div>`;
    const fora = Zap.foraDosGrupos(sessao(), escolhidas, ALUNOS, TURMAS);
    const n = escolhidas.length;
    $('cmEnvios').innerHTML = (n ? `<div class="cm-grupos"><p><b>Quando o WhatsApp abrir, marque ${n===1?'este grupo':`estes ${n} grupos`}:</b></p><ul>${nomes().map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ul>
        <div class="cm-botoes"><a class="btn zap" target="_blank" rel="noopener" data-envio="grupos" href="${escapeHtml(Zap.link('', texto.value))}">💬 Abrir no WhatsApp</a><button class="btn ghost" type="button" data-copiar="grupos">Copiar mensagem</button></div>
        <p class="note">O WhatsApp não deixa o sistema escolher os grupos. Se ele limitar quantos você pode marcar, abra de novo e marque os que faltaram.</p></div>` : '<p class="note al-aviso">Escolha pelo menos uma turma.</p>')
      + (fora.length ? `<h3 class="pt-h">Dançam nesta sessão, mas não estão nesses grupos (${fora.length})</h3><div class="found-list">${fora.map(id=>{ const a = ALUNOS[id], tel = Zap.telefone(a.telefone); return linha(id, a.nome, nomesTurmas(id)+(a.responsavel?' · resp. '+a.responsavel:'')+(tel?'':' · sem telefone com DDD'), Zap.link(a.telefone, mensagem(id))); }).join('')}</div>` : '');
  };
  const mensagem = chave=> chave==='grupos' ? texto.value : Zap.paraAluno(texto.value, ALUNOS[chave].nome);
  const trocarSessao = ()=>{
    enviados.clear();
    escolhidas = Object.keys(TURMAS).filter(t=>(TURMAS[t].sessoes||{})[sessao()]);
    $('cmTurmas').innerHTML = porNome(TURMAS).map(([t,x])=>`<label><input type="checkbox" value="${t}" ${escolhidas.includes(t)?'checked':''}/> ${escapeHtml(x.nome)}</label>`).join('');
    escrever(); envios();
  };
  $('cmSessao').addEventListener('change', ()=>{ editado = false; $('cmRefazer').hidden = true; trocarSessao(); });
  // Texto editado à mão não é refeito sozinho: aparece um botão para refazer.
  const atualizar = ()=>{ escrever(); envios(); $('cmRefazer').hidden = !editado; };
  // Só no "input": redesenhar no "change" faria o primeiro clique no botão de enviar se perder.
  ['cmDia','cmHora','cmLocal','cmObs'].forEach(c=> $(c).addEventListener('input', ()=>{
    atualizar();
    try{ localStorage.setItem('studioa-comunicado', JSON.stringify({ local:$('cmLocal').value.trim(), obs:$('cmObs').value.trim() })); }catch(e){ /* só conveniência */ }
  }));
  $('cmRefazer').addEventListener('click', ()=>{ editado = false; atualizar(); });
  texto.addEventListener('input', ()=>{ editado = true; envios(); });
  $('cmTurmas').addEventListener('change', ()=>{ escolhidas = Array.from(o.querySelectorAll('#cmTurmas input:checked')).map(i=>i.value); atualizar(); });
  $('cmEnvios').addEventListener('click', async e=>{
    const el = e.target.closest('[data-envio],[data-copiar]');
    if(!el) return;
    if(!$('cmDia').value && !editado){ e.preventDefault(); showToast('Preencha o dia da venda'); $('cmDia').focus(); return; }
    if(el.dataset.envio){ enviados.add(el.dataset.envio); setTimeout(envios, 300); return; }
    try{ await navigator.clipboard.writeText(mensagem(el.dataset.copiar)); showToast('Mensagem copiada'); }
    catch(err){ showToast('Não consegui copiar; selecione o texto e copie'); }
  });
  trocarSessao();
}
