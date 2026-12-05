# Diretrizes para agentes

## Mudanças e qualidade do código

- Leia o `README.md` e o código relacionado antes de alterar o projeto. Siga as convenções dos arquivos vizinhos e mantenha o diff focado no pedido, sem formatação em massa ou refatorações incidentais.
- Prefira soluções simples e tipos explícitos nas fronteiras com a API. Não use `any`, coerções de tipo ou supressões apenas para silenciar erros. Preserve contratos existentes; quando uma mudança de contrato for necessária, atualize os consumidores e os testes afetados.
- Em código Angular novo, prefira componentes standalone e `inject()`. Use signals para estado local e valores derivados; mantenha regras de negócio e transformação de dados fora dos templates.
- Em mudanças de interface, use HTML semântico, garanta navegação por teclado, foco visível e rótulos acessíveis. Trate carregamento, erro e estado vazio quando aplicáveis; não dependa só de cor para comunicar informação.
- Reaproveite os componentes e estilos existentes antes de criar novos. Não adicione dependências nem relaxe verificações ou budgets de build só para fazer uma mudança passar.
- Não inclua segredos, tokens nem dados pessoais em código, logs, fixtures ou commits. Atualize a documentação se a mudança alterar a configuração, o uso ou o fluxo de desenvolvimento.

## Testes e validação

- Use o Vitest configurado no projeto e mantenha os `*.spec.ts` ao lado do código testado.
- Teste o comportamento observável, não campos privados nem detalhes de implementação. Para correções, inclua um teste de regressão que falhe sem o conserto. Cubra casos de erro e de limite relevantes à mudança.
- Mantenha os testes determinísticos e independentes da ordem de execução. Simule chamadas externas, use dados fictícios e limpe o estado compartilhado entre testes. Em testes Angular, aguarde `fixture.whenStable()` quando a atualização da interface for assíncrona.
- Antes de entregar mudanças de código, rode `pnpm test --watch=false` e `pnpm build`. Use `pnpm exec prettier --check <arquivos-alterados>` para conferir a formatação e `--write` nos mesmos arquivos para corrigir. Informe quais verificações foram executadas e o motivo de qualquer falha ou verificação não executada.

## Commits e PRs

- Use Conventional Commits no formato `tipo(historia_num): descrição`. No escopo, informe o número da história relacionada, sem `#`. Escreva uma descrição curta em português, com verbo no infinitivo e sem ponto final.
- Escolha o tipo pelo propósito: `feat` para funcionalidade, `fix` para correção, `test` para testes, `docs` para documentação, `refactor` para reorganização sem mudar comportamento e `chore` para manutenção.
- Exemplos: `feat(123): exibir resumo do formulário`, `fix(124): preservar respostas ao voltar` e `docs(125): documentar comandos de validação`.
- Faça commits pequenos e coesos. Na PR, descreva o que mudou, por quê e como foi validado; vincule a issue quando houver e inclua evidência visual se ela ajudar a revisar a mudança de interface.
