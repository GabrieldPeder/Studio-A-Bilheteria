/* Página que a família abre pelo WhatsApp. Tudo vem do próprio link; nada é consultado. */
(()=>{
  const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const desenhar = ()=>{
    const main = document.getElementById('ingressos'), i = Zap.decodificar(location.hash);
    if(!i){
      main.innerHTML = '<div class="aviso"><h1>Não consegui abrir o ingresso</h1><p>O link parece incompleto. Toque nele direto na conversa do WhatsApp ou peça para a secretaria enviar de novo.</p></div>';
      return;
    }
    const n = i.show.toLowerCase(), tema = n.includes('frozen') ? 'frozen' : n.includes('wicked') ? 'wicked' : n.includes('rei') ? 'rei' : '';
    const img = c =>{ const q = qrcode(0,'M'); q.addData(Zap.qr(i.sessao, c)); q.make(); return q.createDataURL(8, 32); };
    main.innerHTML = `<header class="${tema}"><small>Studio A</small><h1>${esc(i.show)}</h1><p>${esc(Zap.quando(i.data, i.hora))}</p><p>${esc(i.nome)}</p></header>
      <p class="dica">${i.cadeiras.length>1 ? `São ${i.cadeiras.length} ingressos. Se todos chegarem juntos, basta mostrar o primeiro QR Code.` : 'Mostre o QR Code na entrada.'} Deixe o brilho da tela no máximo.</p>
      ${i.cadeiras.map(c=>`<section class="${tema}"><div class="lugar"><small>Cadeira</small><b>${esc(c.label)}</b></div><img src="${img(c)}" alt="QR Code da cadeira ${esc(c.label)}"/>${c.codigo?`<p class="codigo">${esc(c.codigo.slice(0,4)+'-'+c.codigo.slice(4))}</p>`:''}${c.cortesia?'<p class="cortesia">Cortesia</p>':''}<p class="regra">${esc(i.show)} · ${esc(Zap.quando(i.data, i.hora))}</p></section>`).join('')}
      <button type="button" id="salvar">Salvar em PDF ou imprimir</button>
      <p class="dica">Cada QR Code entra uma vez só. Não repasse este link.</p>`;
    document.getElementById('salvar').addEventListener('click', ()=> window.print());
  };
  window.addEventListener('hashchange', desenhar);
  desenhar();
})();
