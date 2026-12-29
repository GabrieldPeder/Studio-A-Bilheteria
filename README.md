# Studio A — Bilheteria

Bilheteria estática para o Studio A, pronta para publicar no GitHub Pages. As vendas, reservas e configurações são sincronizadas pelo Firebase Realtime Database; o envio de ingressos por e-mail usa EmailJS diretamente no navegador.

## Estrutura

```text
index.html             # Estrutura da página e carregamento das dependências
assets/
  css/main.css         # Tema, layout responsivo e estilos de impressão
  js/config.js         # Configurações públicas do Firebase e EmailJS
  js/ocupacao.js       # Cópia pública do mapa, sem dados de compradores
  js/alunos.js         # Regras do cadastro de alunos e leitura da planilha
  js/alunos-tela.js    # Aba Alunos
  js/numeracao.js      # Numeração das cadeiras e código dos ingressos
  js/sala-tela.js      # Mapa da sala, trava da numeração e aviso de versão
  js/portaria.js       # Regras da portaria (família, sessão certa)
  js/portaria-tela.js  # Aba Check-in: câmera, resultado e envio sem internet
  js/whatsapp.js       # Link do WhatsApp, ingresso dentro do link e textos
  js/whatsapp-tela.js  # Envio do ingresso e comunicado de venda
  js/ingresso.js       # Página ingresso.html, aberta pela família
  js/vendas.js         # Regras da venda por aluno (saldo, irmãos, exceções)
  js/vendas-tela.js    # Venda por aluno no Painel de Controle
  vendor/              # Leitor de Excel (read-excel-file, licença MIT)
  js/app.js            # Regras da bilheteria, Firebase, check-in e geração de PDF
```

A separação mantém o comportamento atual, mas torna cada responsabilidade mais simples de localizar. O `index.html` carrega `config.js` antes de `app.js`, pois o aplicativo depende das configurações de integrações.

## Dados e privacidade

| Caminho no Firebase | Quem lê | Conteúdo |
| --- | --- | --- |
| `config` | Todos | Espetáculos, sessões, preços e layout da sala |
| `ocupacao` | Todos | Situação de cada cadeira, sem dados do comprador |
| `seats`, `history`, `waitlist` | Só com login | Vendas, histórico e lista de espera |
| `alunos`, `turmas` | Só com login | Matrículas, sessões de cada turma e exceções |

Só quem tem login grava. As regras estão em `database.rules.json`, mas **publicar o site não publica as regras**: elas são coladas no console do Firebase.

### Publicar esta mudança pela primeira vez

Faça fora do horário de venda, com os outros aparelhos fechados:

1. Em **Authentication → Settings → User actions**, desative a criação de contas (sign-up). As regras confiam em qualquer conta logada. Em **Authentication → Users**, confira se só há pessoas da equipe.
2. Em **Realtime Database → Regras**, guarde uma cópia das regras atuais, cole o conteúdo de `database.rules.json` e publique.
3. Publique o site (merge na `main`) logo em seguida. Até lá, o mapa do site antigo não carrega para o público.
4. Abra o site, entre como equipe uma vez e confira o mapa público. Esse login cria a cópia pública.
5. Recarregue a página em todos os aparelhos antes de voltar a vender.

## Sala e numeração

Em **Configurações → Mapa da sala e numeração**, marque as cadeiras de aluno e as fora de uso, trave a numeração e só então cole as etiquetas. Depois de travada, nenhum número muda. A cada ano: remova as sessões antigas, destrave, ajuste a sala e trave de novo.

## Publicar uma versão nova

Mude o número da versão em `versao.json` e em todos os `?v=` e `APP_VERSAO` do `index.html` e do `ingresso.html` (o teste acusa se algum ficar diferente). Quem estiver com o site aberto recebe um aviso para atualizar.

## Matrículas

Na aba **Alunos**, importe o Excel (.xlsx) ou CSV das matrículas. A planilha é lida no próprio navegador, e nada é gravado antes da conferência. Importar de novo atualiza turmas e contatos, sem mexer em sessões marcadas nem exceções.

> **Nunca coloque planilhas de alunos neste repositório**: ele é público.

## Testes

```bash
node --test
```

## Desenvolvimento local

Não há etapa de compilação. Para testar localmente, inicie um servidor estático na raiz do repositório:

```bash
python3 -m http.server 8000
```

Depois, abra `http://localhost:8000`. Não abra o HTML diretamente pelo sistema de arquivos: recursos do navegador, como PWA e Firebase, funcionam de forma mais confiável por HTTP(S).

## Configurações

As configurações de Firebase e EmailJS ficam em `assets/js/config.js`. Elas são chaves públicas de cliente — **não** coloque senhas, chaves privadas ou credenciais administrativas nesse arquivo. A proteção dos dados deve permanecer nas regras do Firebase e nas restrições configuradas no EmailJS.

## Publicação no GitHub Pages

Publique a raiz deste repositório como antes. Como os caminhos de CSS e JavaScript são relativos, `index.html` e a pasta `assets/` devem ser enviados juntos na mesma publicação.
