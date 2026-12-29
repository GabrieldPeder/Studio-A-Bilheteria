# Parte 5 — WhatsApp: ingresso e comunicado de venda

## Por quê
Nada pode ser pago, e o e-mail gratuito tem 200 envios por mês. As famílias já usam WhatsApp e cada
turma tem um grupo.

## Desenho
- Link comum (`wa.me`) com o texto pronto. A pessoa confere e aperta enviar. Sem API.
- **Ingresso:** a mensagem leva um link para `ingresso.html#dados`. A página desenha os QR no próprio
  celular e não consulta o Firebase. Os dados ficam depois do `#`, que o navegador não envia ao servidor.
  Codificação só com letras e números, para o WhatsApp não cortar nem formatar o link.
- Ao terminar a venda, uma janela oferece WhatsApp e e-mail. Quem recebeu pelo WhatsApp (`zapAt`)
  sai do envio de e-mails pendentes.
- **Comunicado:** um aviso geral, sem citar turmas (decisão do usuário). Escolhem-se a sessão e os dados da
  venda; os grupos são marcados à mão no WhatsApp, porque o link não aponta para grupos. Sem emojis, que o
  WhatsApp do computador corrompe. Quem dança na sessão por exceção aparece numa lista recolhida.

## Alternativas
1. **Link com texto pronto (escolhida).** Gratuito e com o número da escola.
2. API oficial: envia sozinha, mas pode ter custo e exige cadastro.
3. Robôs não oficiais: contra os termos do WhatsApp, com risco de perder o número da escola.

O ingresso foi aprovado pelo usuário; o comunicado foi pedido por ele.
