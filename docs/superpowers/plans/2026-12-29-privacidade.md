# Privacidade — plano de implementação

**Goal:** o site público deixa de receber dados de compradores.
**Architecture:** `assets/js/ocupacao.js` (funções puras) define a cópia pública; `app.js` grava as
duas cópias por `writeSeat` e o site público lê só `ocupacao`. `database.rules.json` fecha o resto.
**Tech Stack:** JavaScript sem compilação, Firebase Realtime Database, `node --test`.
**Spec:** `docs/superpowers/specs/2026-12-29-privacidade-design.md`

## Review Focus
- Cópia pública ainda não criada: mostrar aviso, nunca cadeiras livres.
- Aba antiga vendeu sem atualizar a cópia: o próximo login corrige.
- Gravação recusada pelo Firebase: avisar erro, não "Assento atualizado".
- Equipe abre o site público e volta: nomes e buscas continuam funcionando.
- Cadeira extra: mantém o número no mapa público.

## Tarefas
- [x] 1. `publicSeat(d)`, `seatUpdates(sessionId, seatId, data)`, `diffOcupacao(seats, ocupacao)` em
      `assets/js/ocupacao.js`, com testes em `tests/ocupacao.test.js`.
- [x] 2. `app.js`: `writeSeat` em todas as gravações de cadeira; `saveSeat` devolve true/false;
      `syncOcupacao` no login; `attachPublicSeats` no site público. Testes em `tests/app.test.js`.
- [x] 3. `database.rules.json` testado contra o emulador do Firebase; README com a ordem de publicação.
- [x] 4. Conferência no navegador: site público e painel com dados fictícios.
