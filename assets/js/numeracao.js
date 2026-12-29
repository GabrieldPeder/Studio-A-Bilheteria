/**
 * Numeração das cadeiras (igual às etiquetas coladas) e código dos ingressos. Sem tela e sem Firebase.
 */
const Numeracao = (()=>{
  const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0 e 1, que se confundem

  function montar(layout, statusDe){
    const mapa = {};
    let n = 0;
    layout.forEach(f=>{
      for(let c=1; c<=f.left+f.center+f.right; c++){
        const st = statusDe(f.row+c);
        if(st !== 'aluno' && st !== 'indisponivel') mapa[f.row+c] = ++n;
      }
    });
    return { mapa, ultimo:n };
  }
  // Dá os próximos números a quem ainda não tem. Quem já tem número nunca muda.
  function acrescentar(numeracao, ids){
    const mapa = Object.assign({}, numeracao.mapa);
    let ultimo = numeracao.ultimo || 0;
    ids.forEach(id=>{ if(mapa[id] == null) mapa[id] = ++ultimo; });
    return Object.assign({}, numeracao, { mapa, ultimo });
  }
  function novoCodigo(){
    let s = '';
    while(s.length < 8){
      const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
      for(const x of b) if(x < 248 && s.length < 8) s += LETRAS[x % 31]; // 248 = 8 × 31, sem viés
    }
    return s;
  }
  const formatar = c => c.slice(0,4)+'-'+c.slice(4);
  // QR ("STUDIOA|sessão-cadeira-código") ou código digitado. null = não é ingresso.
  function lerIngresso(texto){
    const bruto = String(texto||'').trim(), t = bruto.replace(/^STUDIOA\|/i, '');
    const c = bruto.replace(/[\s-]/g, '').toUpperCase();
    if(/^[A-HJKMNP-Z2-9]{8}$/.test(c)) return { codigo:c };
    const m = t.match(/^(.+)-([A-Z]\d{1,3})(?:-([A-Z0-9]{8}))?$/i);
    return m ? { sessao:m[1].toLowerCase(), cadeira:m[2].toUpperCase(), codigo:(m[3]||'').toUpperCase() } : null;
  }
  return { montar, acrescentar, novoCodigo, formatar, lerIngresso };
})();
if(typeof module !== 'undefined') module.exports = { Numeracao };
