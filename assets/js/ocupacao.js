/**
 * Cópia pública do mapa: diz quais cadeiras estão ocupadas, sem nenhum dado do comprador.
 * "seats" (só equipe) e "ocupacao" (pública) são sempre gravados juntos, via seatUpdates().
 */
function publicSeat(d){
  if(!d || !d.status) return null;
  const seat = { status: d.status === 'convidado' ? 'vendido' : d.status };
  if(d.extra){ seat.extra = true; if(d.extraNumber != null) seat.extraNumber = d.extraNumber; }
  return seat;
}
function seatUpdates(sessionId, seatId, data){
  const path = sessionId + '/' + seatId;
  return { ['seats/' + path]: data, ['ocupacao/' + path]: publicSeat(data) };
}
// Gravações necessárias para a cópia pública ficar igual a "seats" (vazio = já está igual).
function diffOcupacao(seats, ocupacao){
  seats = seats || {}; ocupacao = ocupacao || {};
  const key = d => d ? [d.status, !!d.extra, d.extraNumber ?? ''].join('|') : '';
  const updates = {};
  new Set([...Object.keys(seats), ...Object.keys(ocupacao)]).forEach(sessionId=>{
    if(sessionId.startsWith('_')) return;
    const from = seats[sessionId] || {}, to = ocupacao[sessionId] || {};
    new Set([...Object.keys(from), ...Object.keys(to)]).forEach(seatId=>{
      const wanted = publicSeat(from[seatId]);
      if(key(wanted) !== key(to[seatId])) updates['ocupacao/' + sessionId + '/' + seatId] = wanted;
    });
  });
  return updates;
}
if(typeof module !== 'undefined') module.exports = { publicSeat, seatUpdates, diffOcupacao };
