/* ---------- Aba Alunos: turmas, sessões e exceções numa tela só ---------- */
let ALUNOS = {};
let TURMAS = {};
let alunosRefs = [];
const turmasAbertas = new Set();
let alunosBusca = '';
let alunosSoExcecoes = false;
let alunosSessoesPassadas = false;

function detachAlunos(){
  alunosRefs.forEach(([ref, cb])=> ref.off('value', cb));
  alunosRefs = [];
}
function limparAlunos(){ detachAlunos(); ALUNOS = {}; TURMAS = {}; }

function colunasDeSessao(){
  const agora = Date.now(), todas = [];
  (CONFIG.shows||[]).forEach(show=>(show.sessions||[]).forEach(se=>{
    const fim = se.date ? new Date(se.date+'T23:59:59').getTime() : Infinity;
    todas.push({ id:se.id, show:show.name, label:sessionLabel(se), passada:fim < agora });
  }));
  return { visiveis: todas.filter(s=> alunosSessoesPassadas || !s.passada), passadas: todas.filter(s=>s.passada).length };
}
function porNome(obj){
  return Object.entries(obj).sort((a,b)=> String(a[1].nome||'').localeCompare(String(b[1].nome||''), 'pt-BR'));
}
async function gravarAlunos(updates, ok){
  try{ await db.ref().update(updates); if(ok) showToast(ok); return true; }
  catch(e){ console.error('Erro ao gravar alunos:', e); showToast('Erro ao gravar — nada foi alterado'); return false; }
}

function renderAlunos(){
  if(!currentUser){ renderLoginScreen(); return; }
  detachLiveSeats(); detachAlunos();
  document.getElementById('content').innerHTML = `<div class="panel">
    <h2>Alunos, turmas e sessões</h2>
    <p class="note" style="margin:-6px 0 14px;">Marque as sessões da turma e todos os alunos dela acompanham. Abra a turma na seta para mudar só um aluno: o que ficar diferente da turma vira exceção.</p>
    <div class="row">
      <button class="btn gold tiny" id="btnImportar" type="button">⬆️ Importar matrículas</button>
      <button class="btn ghost tiny" id="btnNovoAluno" type="button">+ Aluno</button>
      <button class="btn ghost tiny" id="btnNovaTurma" type="button">+ Turma</button>
      <button class="btn ghost tiny" id="btnComunicado" type="button">💬 Comunicado de venda</button>
    </div>
    <div class="search-box" style="margin:14px 0 8px;"><input id="alunosBusca" aria-label="Buscar aluno ou responsável" placeholder="Buscar aluno ou responsável…" value="${escapeHtml(alunosBusca)}"/></div>
    <div class="alunos-filtros">
      <label><input type="checkbox" id="soExcecoes" ${alunosSoExcecoes?'checked':''}/> <span id="soExcecoesTxt">Só exceções</span></label>
      <label id="passadasWrap"><input type="checkbox" id="verPassadas" ${alunosSessoesPassadas?'checked':''}/> Mostrar sessões que já passaram</label>
    </div>
    <div id="alunosTabela"><div class="empty">Carregando…</div></div>
  </div>`;
  const $ = id => document.getElementById(id);
  $('btnImportar').addEventListener('click', abrirImportacao);
  $('btnNovoAluno').addEventListener('click', ()=> abrirAluno(null));
  $('btnComunicado').addEventListener('click', abrirComunicado);
  $('btnNovaTurma').addEventListener('click', ()=> abrirTurma(null));
  $('alunosBusca').addEventListener('input', e=>{ alunosBusca = e.target.value; desenharAlunos(); });
  $('soExcecoes').addEventListener('change', e=>{ alunosSoExcecoes = e.target.checked; desenharAlunos(); });
  $('verPassadas').addEventListener('change', e=>{ alunosSessoesPassadas = e.target.checked; desenharAlunos(); });
  $('alunosTabela').addEventListener('click', cliqueAlunos);
  $('alunosTabela').addEventListener('change', mudancaAlunos);

  ouvirAlunos();
}
// Usado pela aba Alunos e pelo Painel (venda por aluno). Chamar de novo não repete a leitura.
function ouvirAlunos(){
  if(alunosRefs.length) return;
  const chegou = {};
  const ouvir = (no, guardar)=>{
    const ref = db.ref(no);
    const cb = snap=>{ guardar(snap.val() || {}); chegou[no] = true; if(chegou.turmas && chegou.alunos){ desenharAlunos(); desenharVenda(); } };
    alunosRefs.push([ref, cb]);
    ref.on('value', cb, ()=>{
      const box = document.getElementById('alunosTabela');
      if(box) box.innerHTML = '<div class="empty">O Firebase recusou a leitura dos alunos. Publique as regras de <code>database.rules.json</code> e abra esta aba de novo.</div>';
    });
  };
  ouvir('turmas', v=>{ TURMAS = v; });
  ouvir('alunos', v=>{ ALUNOS = v; });
}

function desenharAlunos(){
  const box = document.getElementById('alunosTabela');
  if(!box || currentTab !== 'alunos') return;
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
  const { visiveis:cols, passadas } = colunasDeSessao();
  document.getElementById('passadasWrap').style.display = passadas ? '' : 'none';

  const excecoes = a => cols.filter(s=> Alunos.participa(a, s.id, TURMAS).excecao);
  document.getElementById('soExcecoesTxt').textContent = `Só exceções (${Object.values(ALUNOS).filter(a=>excecoes(a).length).length})`;
  if(!Object.keys(ALUNOS).length && !Object.keys(TURMAS).length){
    box.innerHTML = '<div class="empty">Nenhum aluno ainda. Importe a planilha de matrículas ou adicione um aluno.</div>';
    return;
  }

  const termo = Alunos.norm(alunosBusca), filtrando = !!termo || alunosSoExcecoes;
  const passa = a => (!termo || Alunos.norm(a.nome+' '+(a.responsavel||'')).includes(termo)) && (!alunosSoExcecoes || excecoes(a).length);
  const lista = porNome(ALUNOS);
  const vazio = '<td class="al-sem">—</td>';
  const todasTurmas = porNome(TURMAS);

  const linhaAluno = ([id,a], grupo)=>{
    const outras = Alunos.turmasDo(a).filter(t=> t!==grupo && TURMAS[t]).map(t=>TURMAS[t].nome);
    return `<tr class="al-aluno"><th scope="row"><button class="al-nome" type="button" data-editar="${id}" title="Editar aluno">${escapeHtml(a.nome)}</button>${outras.length?`<small>também é de ${escapeHtml(outras.join(', '))}</small>`:''}</th>${cols.map(s=>{
      const p = Alunos.participa(a, s.id, TURMAS), com = ((a.sessoes||{})[s.id]||{}).com || '';
      const extra = !p.excecao ? '' : p['dança']
        ? `<select class="al-com" data-k="c${grupo}${id}${s.id}" data-com="${id}" data-s="${s.id}" aria-label="Com qual turma ${escapeHtml(a.nome)} dança"><option value="">com quem?</option>${todasTurmas.filter(([t])=> !(a.turmas||{})[t]).map(([t,x])=>`<option value="${t}" ${t===com?'selected':''}>com ${escapeHtml(x.nome)}</option>`).join('')}</select>`
        : '<small>não dança</small>';
      return `<td class="${p.excecao?'al-exc':''}"><input type="checkbox" data-k="a${grupo}${id}${s.id}" data-aluno="${id}" data-s="${s.id}" ${p['dança']?'checked':''} aria-label="${escapeHtml(a.nome)}: ${escapeHtml(s.show)} ${escapeHtml(s.label)}"/>${extra}</td>`;
    }).join('')}</tr>`;
  };
  const grupo = (id, turma)=>{
    const membros = lista.filter(([,a])=> id ? (a.turmas||{})[id] : !Alunos.turmasDo(a).some(t=>TURMAS[t]));
    const convidados = !id ? [] : lista.filter(([,a])=> !(a.turmas||{})[id] && cols.some(s=>{ const p = Alunos.participa(a,s.id,TURMAS); return p.excecao && p['dança'] && a.sessoes[s.id].com===id; }));
    const vm = membros.filter(([,a])=>passa(a)), vc = convidados.filter(([,a])=>passa(a));
    if((filtrando && !vm.length && !vc.length) || (!id && !membros.length)) return '';
    const aberta = filtrando || turmasAbertas.has(id), n = membros.length;
    let html = `<tr class="al-turma"><th scope="row"><div class="al-cab"><button type="button" class="al-seta" data-k="t${id}" data-abrir="${id}" aria-expanded="${aberta}"><span aria-hidden="true">${aberta?'▾':'▸'}</span> <span><b>${escapeHtml(turma.nome)}</b><small>${n} ${n===1?'aluno':'alunos'}${convidados.length?` + ${convidados.length} de fora`:''}</small></span></button>${id?`<button type="button" class="al-lapis" data-turma-editar="${id}" aria-label="Editar turma ${escapeHtml(turma.nome)}">✏️</button>`:''}</div></th>${cols.map(s=> id
      ? `<td><input type="checkbox" data-k="s${id}${s.id}" data-turma="${id}" data-s="${s.id}" ${(turma.sessoes||{})[s.id]?'checked':''} aria-label="Turma ${escapeHtml(turma.nome)}: ${escapeHtml(s.show)} ${escapeHtml(s.label)}"/></td>` : vazio).join('')}</tr>`;
    if(aberta){
      html += vm.map(x=>linhaAluno(x, id)).join('');
      html += vc.map(([aid,a])=>`<tr class="al-aluno al-fora"><th scope="row"><button class="al-nome" type="button" data-editar="${aid}">${escapeHtml(a.nome)}</button><small>de fora: ${escapeHtml(Alunos.turmasDo(a).filter(t=>TURMAS[t]).map(t=>TURMAS[t].nome).join(', ') || 'sem turma')}</small></th>${cols.map(s=>{
        const p = Alunos.participa(a,s.id,TURMAS);
        return p.excecao && p['dança'] && a.sessoes[s.id].com===id ? '<td class="al-exc" aria-label="dança com esta turma">✓</td>' : vazio;
      }).join('')}</tr>`).join('');
      if(!vm.length && !vc.length) html += `<tr class="al-aluno"><td colspan="${cols.length+1}" class="al-sem">Nenhum aluno nesta turma.</td></tr>`;
    }
    return html;
  };
  const corpo = todasTurmas.map(([id,t])=>grupo(id,t)).join('') + grupo('', {nome:'Sem turma'});
  box.innerHTML = `${cols.length ? '' : '<p class="note al-aviso">Nenhuma sessão futura cadastrada. Crie as próximas em Configurações → Espetáculos e sessões para poder marcar.</p>'}
    ${corpo ? `<div class="al-rolagem"><table class="al-tabela"><thead><tr><th scope="col">Turma e alunos</th>${cols.map(s=>`<th scope="col">${escapeHtml(s.show)}<small>${escapeHtml(s.label)}</small></th>`).join('')}</tr></thead><tbody>${corpo}</tbody></table></div>
    <p class="note"><span class="al-exc al-amostra"></span> Diferente da turma (exceção)</p>` : '<div class="empty">Nenhum aluno encontrado.</div>'}`;
  if(foco){ const el = Array.from(box.querySelectorAll('[data-k]')).find(x=>x.dataset.k===foco); if(el) el.focus({preventScroll:true}); }
}

function cliqueAlunos(e){
  const b = e.target.closest('button');
  if(!b) return;
  if(b.dataset.abrir !== undefined){
    const id = b.dataset.abrir;
    if(turmasAbertas.has(id)) turmasAbertas.delete(id); else turmasAbertas.add(id);
    desenharAlunos();
  }
  else if(b.dataset.editar) abrirAluno(b.dataset.editar);
  else if(b.dataset.turmaEditar) abrirTurma(b.dataset.turmaEditar);
}
async function mudancaAlunos(e){
  const { turma, aluno, com, s } = e.target.dataset;
  let updates;
  if(turma) updates = { [`turmas/${turma}/sessoes/${s}`]: e.target.checked ? true : null };
  else if(aluno) updates = { [`alunos/${aluno}/sessoes/${s}`]: Alunos.novaMarcacao(ALUNOS[aluno], s, e.target.checked, TURMAS, { at:Date.now(), by: currentUser ? currentUser.email : '?' }) };
  else if(com) updates = { [`alunos/${com}/sessoes/${s}/com`]: e.target.value };
  else return;
  if(!await gravarAlunos(updates)) desenharAlunos();
}

/* ---------- Janelas ---------- */
function abrirJanela(html, largura){
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="modal al-modal" role="dialog" aria-modal="true" style="max-width:${largura||440}px;">${html}</div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e=>{ if(e.target.closest('[data-fechar]')) overlay.remove(); });
  overlay.addEventListener('keydown', e=>{ if(e.key==='Escape') overlay.remove(); });
  return overlay;
}
function abrirAluno(id){
  const a = id ? ALUNOS[id] : { nome:'' };
  if(!a) return;
  const campo = (c, rotulo, tipo)=>`<div class="field"><label for="al_${c}">${rotulo}</label><input id="al_${c}" type="${tipo||'text'}" value="${escapeHtml(String(a[c]||''))}"/></div>`;
  const o = abrirJanela(`<h3>${id?'Editar aluno':'Novo aluno'}</h3><div class="sub">Só o nome é obrigatório.</div>
    ${campo('nome','Nome')}
    <div class="field"><label>Turmas</label><div class="al-turmas">${porNome(TURMAS).map(([t,x])=>`<label><input type="checkbox" value="${t}" ${(a.turmas||{})[t]?'checked':''}/> ${escapeHtml(x.nome)}</label>`).join('') || '<span class="note">Nenhuma turma cadastrada.</span>'}</div></div>
    ${campo('responsavel','Responsável')}${campo('telefone','Telefone','tel')}${campo('email','E-mail','email')}
    <div class="modal-actions">${id?'<button class="btn danger tiny" id="al_excluir" type="button">Excluir</button>':'<span></span>'}<div style="display:flex;gap:8px;"><button class="btn ghost" type="button" data-fechar>Cancelar</button><button class="btn gold" id="al_salvar" type="button">Salvar</button></div></div>`);
  const v = c => o.querySelector('#al_'+c).value.trim();
  o.querySelector('#al_nome').focus();
  o.querySelector('#al_salvar').addEventListener('click', async ()=>{
    if(!v('nome')){ showToast('Preencha o nome'); return; }
    const turmas = {};
    o.querySelectorAll('.al-turmas input:checked').forEach(i=>{ turmas[i.value] = true; });
    const alvo = 'alunos/'+(id || uid('a'));
    const updates = { [alvo+'/turmas']: Object.keys(turmas).length ? turmas : null };
    ['nome','responsavel','telefone','email'].forEach(c=>{ updates[alvo+'/'+c] = v(c); });
    if(await gravarAlunos(updates, 'Aluno salvo')) o.remove();
  });
  const ex = o.querySelector('#al_excluir');
  if(ex) ex.addEventListener('click', async ()=>{
    if(!confirm('Excluir '+a.nome+' do cadastro? Os ingressos já vendidos não mudam.')) return;
    if(await gravarAlunos({ ['alunos/'+id]: null }, 'Aluno excluído')) o.remove();
  });
}
function abrirTurma(id){
  const t = id ? TURMAS[id] : { nome:'' };
  if(!t) return;
  const o = abrirJanela(`<h3>${id?'Editar turma':'Nova turma'}</h3><div class="sub">As sessões são marcadas na tabela.</div>
    <div class="field"><label for="tu_nome">Nome da turma</label><input id="tu_nome" value="${escapeHtml(t.nome||'')}"/></div>
    <div class="modal-actions">${id?'<button class="btn danger tiny" id="tu_excluir" type="button">Excluir</button>':'<span></span>'}<div style="display:flex;gap:8px;"><button class="btn ghost" type="button" data-fechar>Cancelar</button><button class="btn gold" id="tu_salvar" type="button">Salvar</button></div></div>`);
  o.querySelector('#tu_nome').focus();
  o.querySelector('#tu_salvar').addEventListener('click', async ()=>{
    const nome = o.querySelector('#tu_nome').value.trim();
    if(!nome){ showToast('Preencha o nome da turma'); return; }
    if(Object.entries(TURMAS).some(([x,y])=> x!==id && Alunos.norm(y.nome)===Alunos.norm(nome))){ showToast('Já existe uma turma com esse nome'); return; }
    if(await gravarAlunos({ [`turmas/${id||uid('t')}/nome`]: nome }, 'Turma salva')) o.remove();
  });
  const ex = o.querySelector('#tu_excluir');
  if(ex) ex.addEventListener('click', async ()=>{
    const membros = Object.keys(ALUNOS).filter(a=> (ALUNOS[a].turmas||{})[id]);
    if(!confirm(`Excluir a turma ${t.nome}? ${membros.length ? membros.length+' aluno(s) continuam no cadastro, mas perdem as sessões desta turma.' : ''}`)) return;
    const updates = { ['turmas/'+id]: null };
    membros.forEach(a=>{ updates[`alunos/${a}/turmas/${id}`] = null; });
    if(await gravarAlunos(updates, 'Turma excluída')) o.remove();
  });
}

/* ---------- Importar matrículas ---------- */
function carregarLeitorExcel(){
  if(window.readXlsxFile) return Promise.resolve();
  return new Promise((ok, erro)=>{
    const s = document.createElement('script');
    s.src = 'assets/vendor/read-excel-file-9.3.33.min.js';
    s.onload = ok; s.onerror = ()=> erro(new Error('leitor de Excel não carregou'));
    document.head.appendChild(s);
  });
}
// Devolve as abas com conteúdo: [{nome, linhas}]
async function lerPlanilha(file){
  const nome = file.name.toLowerCase();
  if(nome.endsWith('.xlsx')){
    await carregarLeitorExcel();
    return (await window.readXlsxFile(file))
      .map(a=>({ nome:a.sheet, linhas:a.data.map(l=> l.map(c=> c==null ? '' : String(c))) }))
      .filter(a=> a.linhas.length);
  }
  if(nome.endsWith('.csv') || nome.endsWith('.txt')) return [{ nome:'', linhas:Alunos.lerCsv(Alunos.decodificar(new Uint8Array(await file.arrayBuffer()))) }];
  throw new Error('formato');
}
function abrirImportacao(){
  const o = abrirJanela(`<h3>Importar matrículas</h3>
    <div class="sub">Excel (.xlsx) ou CSV. Nada é gravado antes de você conferir.</div>
    <div class="field"><label for="im_arq">Planilha</label><input id="im_arq" type="file" accept=".xlsx,.csv,.txt"/></div>
    <div id="im_corpo" aria-live="polite"></div>
    <div class="modal-actions" style="justify-content:flex-end;"><button class="btn ghost" type="button" data-fechar>Cancelar</button><button class="btn gold" id="im_gravar" type="button" disabled>Gravar</button></div>`, 560);
  const corpo = o.querySelector('#im_corpo'), gravar = o.querySelector('#im_gravar');
  let plano = null;
  o.querySelector('#im_arq').addEventListener('change', async e=>{
    const file = e.target.files[0];
    plano = null; gravar.disabled = true;
    if(!file) return;
    corpo.innerHTML = '<p class="note">Lendo a planilha…</p>';
    let abas;
    try{ abas = await lerPlanilha(file); }
    catch(err){
      console.error('Erro ao ler a planilha:', err);
      corpo.innerHTML = '<p class="note al-aviso">Não consegui ler esse arquivo. Abra no Excel, use Salvar como → "Pasta de Trabalho do Excel (.xlsx)" e tente de novo.</p>';
      return;
    }
    if(abas.length < 2){ corpo.innerHTML = '<div id="im_dados"></div>'; mostrarAba(abas[0] ? abas[0].linhas : []); return; }
    corpo.innerHTML = `<div class="field"><label for="im_aba">Aba da planilha</label><select id="im_aba"><option value="todas">Todas as abas (cada aba é uma turma)</option>${abas.map((a,i)=>`<option value="${i}">${escapeHtml(a.nome)}</option>`).join('')}</select></div><div id="im_dados"></div>`;
    corpo.querySelector('#im_aba').addEventListener('change', e=> mostrarAba(e.target.value==='todas' ? Alunos.juntarAbas(abas) : abas[+e.target.value].linhas));
    const porAba = Alunos.umaAbaPorTurma(abas);
    corpo.querySelector('#im_aba').value = porAba ? 'todas' : '0';
    mostrarAba(porAba ? Alunos.juntarAbas(abas) : abas[0].linhas);
  });
  function mostrarAba(linhas){
    const dadosBox = corpo.querySelector('#im_dados');
    plano = null; gravar.disabled = true;
    const t = Alunos.linhaDeTitulos(linhas), titulos = linhas[t] || [], dados = linhas.slice(t+1);
    if(!dados.length){ dadosBox.innerHTML = '<p class="note al-aviso">Essa aba não tem linhas de alunos.</p>'; return; }
    const achadas = Alunos.acharColunas(titulos);
    const largura = Math.max(...linhas.map(l=>l.length));
    const opcoes = sel => `<option value="-1">— não tem —</option>` + Array.from({length:largura}, (_,i)=>`<option value="${i}" ${i===sel?'selected':''}>${escapeHtml(String(titulos[i]||'').trim() || 'Coluna '+(i+1))}</option>`).join('');
    dadosBox.innerHTML = `<p class="note">Confira qual coluna é cada informação:</p><div class="al-colunas">${[['nome','Nome do aluno'],['turma','Turma'],['responsavel','Responsável'],['telefone','Telefone'],['email','E-mail']].map(([c,r])=>`<div class="field"><label for="im_${c}">${r}</label><select id="im_${c}" data-col="${c}">${opcoes(achadas[c])}</select></div>`).join('')}</div><div id="im_resumo"></div>`;
    const resumir = ()=>{
      const col = {};
      corpo.querySelectorAll('[data-col]').forEach(s=>{ col[s.dataset.col] = +s.value; });
      const box = corpo.querySelector('#im_resumo');
      if(col.nome < 0){ plano = null; gravar.disabled = true; box.innerHTML = '<p class="note al-aviso">Escolha a coluna com o nome do aluno.</p>'; return; }
      plano = Alunos.planejar(dados, col, ALUNOS, TURMAS, uid);
      const r = plano.resumo, nomes = l => escapeHtml(l.slice(0,12).join(', ')) + (l.length>12 ? ` e mais ${l.length-12}` : '');
      box.innerHTML = `<div class="al-resumo"><p><b>${r.novos}</b> ${r.novos===1?'aluno novo':'alunos novos'} · <b>${r.atualizados}</b> já no cadastro</p>
        <p>${Object.entries(r.porTurma).sort((a,b)=>a[0].localeCompare(b[0],'pt-BR')).map(([n,q])=>`<span class="badge aluno">${escapeHtml(n)}: ${q}</span>`).join(' ')}</p>
        ${r.turmasNovas.length ? `<p>Turmas que serão criadas: ${nomes(r.turmasNovas)}</p>` : ''}
        ${r.semTurma.length ? `<p class="al-aviso">${r.semTurma.length} sem turma: ${nomes(r.semTurma)}</p>` : ''}
        ${r.semNome ? `<p class="al-aviso">${r.semNome} linha(s) sem nome serão ignoradas</p>` : ''}
        ${r.foraDaPlanilha.length ? `<p class="al-aviso">${r.foraDaPlanilha.length} do cadastro não estão nesta planilha e serão mantidos: ${nomes(r.foraDaPlanilha)}</p>` : ''}
        <p class="note">Sessões marcadas e exceções não mudam.</p></div>`;
      gravar.disabled = !Object.keys(plano.updates).length;
      if(gravar.disabled) box.insertAdjacentHTML('beforeend', '<p class="note">Nada novo para gravar.</p>');
    };
    corpo.querySelectorAll('[data-col]').forEach(s=> s.addEventListener('change', resumir));
    resumir();
  }
  gravar.addEventListener('click', async ()=>{
    if(!plano) return;
    gravar.disabled = true;
    if(await gravarAlunos(plano.updates, 'Matrículas importadas')) o.remove(); else gravar.disabled = false;
  });
}
