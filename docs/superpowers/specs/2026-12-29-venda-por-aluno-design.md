# Parte 2B — Venda por aluno

## Por quê
Uma secretária atende uma fila e hoje controla de cabeça os 5 ingressos por aluno. Cada família
precisa ser atendida rápido, e as diretoras abrem exceções na hora.

## Objetivo
- Buscar o aluno, ver saldo e sessões, clicar nas cadeiras e vender de uma vez.
- Cada ingresso guarda o comprador **e o aluno** (pedido do usuário: lista de alunos abaixo do nome
  do comprador, também ao abrir uma cadeira já vendida).
- Mostrar quem ainda não comprou e quais vendas saíram da regra.
- Editar um comprador não apaga check-in nem "e-mail enviado".

Não pode acontecer: o sistema impedir uma venda por regra; algo pago; dado de aluno no site público.

## Alternativas
1. **Aluno gravado na cadeira, saldo calculado na hora (escolhida).** Liberar a cadeira devolve o
   saldo sozinho; não há contador para sair de sincronia.
2. Contador de saldo no aluno: rápido de ler, mas erra se uma gravação falhar no meio.
3. Só texto livre com o nome do aluno: não soma direito.

Fluxo aprovado pelo usuário em esboço.

## Regras
- Saldo = limite (5, ajustável em Configurações) − ingressos `vendido` do aluno em todas as sessões
  cadastradas. Cortesia (`convidado`) não gasta.
- Irmãos são sugeridos por mesmo responsável ou telefone. Os ingressos são divididos entre os
  alunos da venda, um a um, primeiro entre os que dançam na sessão e têm saldo.
- Fora da regra (saldo ou sessão): avisa, vende com um clique e grava `fora` e `autorizado`.
- Antes de gravar, confere se a cadeira mudou desde que foi escolhida. É uma proteção simples, para
  a realidade de uma secretária; não substitui trava no servidor.
- Trocar o e-mail deixa o ingresso pendente de envio de novo.

Cadeira ganha: `alunoId`, `alunoNome`, `fora`, `autorizado`. As regras do Firebase não mudam.
