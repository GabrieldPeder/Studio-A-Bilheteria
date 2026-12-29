# Parte 1 — Privacidade dos compradores

## Por quê
O site público lê `seats/{sessão}` inteiro, sem login. Isso envia nome, telefone, e-mail e
observação dos compradores a qualquer visitante, e o mapa mostra o nome ao passar o mouse.

## Objetivo
- O site público recebe só a situação de cada cadeira; dados do comprador exigem login.
- O mapa público continua ao vivo, com o mesmo visual e a mesma numeração.
- As vendas já gravadas não são movidas nem alteradas.

Fora desta parte: venda dupla, numeração fixa, QR, portaria e relatório (partes 2 a 5).
Não pode acontecer: o mapa público mostrar como livre uma cadeira vendida porque a cópia
pública ainda não foi criada.

## Alternativas
1. **Cópia pública separada (escolhida).** `ocupacao/{sessão}/{cadeira}` guarda só a situação e é
   gravada junto com `seats`, na mesma operação. Não mexe nos dados atuais. Custo: manter duas
   cópias iguais, por isso há uma única função de gravação e uma conferência a cada login.
2. Mover os dados pessoais para outro nó e deixar `seats` público. Exige migrar todas as vendas e
   mudar todas as telas; uma falha no meio expõe ou perde dados.
3. Servidor intermediário (Cloud Functions). Exige plano pago do Firebase.

O usuário aprovou o resultado e a ordem das partes; a escolha da alternativa 1 é do Claude.

## Desenho
- Cadeira pública: `{status, extra?, extraNumber?}`. Convidado aparece como `vendido`.
- `ocupacao/_atualizadoEm` indica que a cópia existe. Sem ele, o site público mostra
  "Mapa em atualização" em vez do mapa.
- A cada login da equipe, a cópia é comparada com `seats` e só as diferenças são gravadas.
- A memória do mapa público é separada da memória da equipe.
- `database.rules.json`: `config` e `ocupacao` com leitura pública; `seats`, `history` e `waitlist`
  só com login; toda escrita só com login.

## Publicação
1. Desativar a criação de contas por visitantes no Firebase Authentication, porque as regras
   confiam em qualquer conta logada.
2. Publicar as regras. 3. Publicar o site logo em seguida. 4. Entrar uma vez como equipe.
5. Recarregar a página em todos os aparelhos.
