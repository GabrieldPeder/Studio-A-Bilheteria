# Parte 3 — Numeração travada e ingresso confiável

## Por quê
A escola cola etiquetas de 1 a N nas cadeiras à venda, uma vez por ano, para todas as sessões. O
sistema recontava os números a cada cadeira marcada como aluno. No Frozen de 2026 isso trocou os
números depois das vendas, e duas pessoas ficaram com o mesmo lugar.

## Desenho
- **Sala única.** `config/sala/{cadeira}` = `aluno` ou `venda`, só quando difere da regra do layout
  (bloco direito = alunos). Fora de uso continua em `config/globalUnavailable`. Vale para todas as sessões.
- **Numeração.** Antes de travar: contagem corrida da sala, pulando aluno e fora de uso. Ao travar,
  grava `config/numeracao {mapa, ultimo, travadaEm}` e nada mais recalcula. Cadeira liberada depois
  recebe `ultimo + 1`.
- A primeira venda com a numeração aberta pede para travar.
- Travada, o formato das fileiras não pode ser editado (mudaria o significado das cadeiras).
- Mudar cadeira vendida para não vendida pede confirmação com o nome do comprador.
- **QR.** Cada venda nova ganha `codigo` aleatório de 8 caracteres. O check-in confere o código.
  Ingressos sem código (vendidos antes desta versão) continuam aceitos.
- **Versão.** Os arquivos levam `?v=`, e o site compara com `versao.json` para avisar que há uma nova.
- `saveConfig` deixa de regravar a configuração inteira: uma aba antiga apagaria a numeração. E não
  grava se a configuração não foi lida.

## Alternativas
1. **Mapa travado na sala (escolhida).** Igual às etiquetas físicas.
2. Guardar o número em cada ingresso: o ingresso não muda, mas o mapa e as próximas vendas mudariam.
3. Numeração por sessão: as etiquetas são as mesmas o ano todo, só criaria divergência.

Montar/travar/vender e a sala única foram confirmados pelo usuário.
