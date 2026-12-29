# Parte 4 — Portaria

## Por quê
Uma ou duas pessoas liam os ingressos, um QR por vez, e a fila travou. Famílias têm vários ingressos.
O check-in também aceitava ingresso de outra sessão. A internet do local é mediana.

## Desenho
- Escolhe-se a sessão (sugerida pela data e hora). Ingresso de outra é recusado, dizendo de qual é.
- Um QR mostra todos os ingressos do mesmo comprador (mesmo e-mail, telefone, ou nome + aluno).
  Entram todos ou só os marcados. Ingresso sozinho entra direto.
- Tela inteira colorida, som e vibração. Busca por comprador ou aluno.
- Leitor de QR do próprio aparelho quando existe; senão, jsQR em imagem reduzida.
- Os ingressos da sessão ficam na memória e atualizam ao vivo. A entrada aparece na hora e é
  confirmada depois; o que não foi enviado fica guardado no aparelho e é reenviado ao reabrir.
- Grava só `checkin` e `checkinAt`, sem regravar a cadeira.

Limite aceito: dois celulares sem internet ao mesmo tempo podem aceitar o mesmo ingresso.

## Alternativas
1. **Família por comprador, no JavaScript atual (escolhida).**
2. Um QR por compra: exigiria outro formato de ingresso e não atende quem chega separado.
3. Aplicativo próprio: publicação paga na App Store e instalação em cada celular.

Aprovado pelo usuário em esboço.
