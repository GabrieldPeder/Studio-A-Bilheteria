# Parte 2A — Cadastro de alunos, turmas e sessões

## Por quê
Na venda há uma secretária e uma fila. O limite de ingressos é por aluno, e o aluno compra para as
sessões em que dança. O sistema não conhece alunos. As exceções são muitas e decididas na hora pelas
diretoras (quem ajuda outra turma, personagens), então nada pode travar.

## Objetivo
- Importar as matrículas (fecham em agosto) de Excel ou CSV, conferindo antes de gravar.
- Marcar as sessões da turma inteira e, por aluno, o que for diferente.
- Uma tela só: a turma abre com uma seta e mostra os alunos com as mesmas caixas de sessão.

Fora desta parte (2B): saldo de ingressos, irmãos, cortesias, venda por aluno, quem não comprou.
Não pode acontecer: importar de novo apagar sessões ou exceções; travar a secretária; algo pago.

## Alternativas
1. **Regra pela turma + diferença por aluno (escolhida).** Mudar a turma atualiza todos, e a exceção
   é só o que difere.
2. Lista de sessões copiada em cada aluno: mudar a turma exigiria reescrever todos.
3. Regras que bloqueiam: não combina com a rotina da escola.

Tela única aprovada pelo usuário a partir de um esboço.

## Dados (só com login)
- `turmas/{id}`: `{nome, sessoes:{sessão:true}}`
- `alunos/{id}`: `{nome, turmas:{turma:true}, responsavel, telefone, email, sessoes:{sessão:{v, com, at, by}}}`
  - `v` true = dança além da turma; false = não dança. `com` = turma com quem dança (opcional).

## Decisões do Claude
- Aluno repetido na planilha em turmas diferentes vira um aluno com duas turmas.
- Quem está no cadastro e não na planilha é mantido e listado no resumo.
- Sessões que já passaram ficam escondidas, com opção de mostrar.
- Leitor de Excel (MIT) incluído no projeto, sem serviço externo; a planilha não sai do navegador.
