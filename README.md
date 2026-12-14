# PhotoClass

App do Colégio Arena para organizar as fotos das atividades escolares por aluno, usando reconhecimento facial.

A professora cadastra os alunos com fotos de referência. Depois, envia as fotos das atividades (da galeria ou tiradas direto pela câmera do celular). O app reconhece quem aparece em cada foto e guarda a foto na pasta certa do Google Drive. As fotos que ele não consegue identificar ficam para a professora revisar.

## Telas

| Tela | Arquivo | O que faz |
|---|---|---|
| Login | `index.html` | Entrada com e-mail e senha. No primeiro acesso, a professora precisa trocar a senha inicial. |
| Painel | `dashboard.html` | Resumo: alunos, turmas ativas e fotos pendentes de revisão. |
| Alunos | `alunos.html` | Cadastro de alunos com até 3 fotos de referência e turma escolhida numa lista fixa. |
| Fotos | `fotos.html` | Envio de até 50 fotos por vez, com nome da atividade. Faz o reconhecimento facial e salva no Drive. |
| Revisão | `revisao.html` | Fotos que o reconhecimento não resolveu, para a professora indicar o aluno. |
| Galeria | `galeria.html` | Navegação por atividade (Turma > Mês > Atividade) ou por aluno, com links para abrir no Drive. |
| Registros do Aluno | `portfolio.html` | Envio manual (sem reconhecimento) de fotos, vídeos e documentos de um aluno. |
| Professoras | `professores.html` | Só para admin: cria o login da professora e define quais turmas ela acessa. |
| Guia | `guia.html` | Guia rápido de uso, com capturas de tela. |

Em todas as páginas principais aparecem:

- um aviso quando há fotos pendentes de revisão;
- um aviso quando uma nova versão do app foi publicada.

## Como funciona

**Reconhecimento facial.** Usa face-api.js (TensorFlow.js) rodando no navegador da professora. Nenhuma foto sai do aparelho antes de ser salva. Quando a professora confirma um aluno manualmente numa foto com uma pessoa só, essa foto vira mais uma referência dele ("aprendizado"). Assim, o reconhecimento melhora com o uso.

**Google Drive.** Cada segmento tem uma pasta raiz na conta de Drive da coordenação. O app cria as pastas sozinho:

- Fotos de atividade: `Turma > Aluno > Atividade > foto.jpg`
- Fotos não identificadas: `Turma > Não identificados > Atividade > foto.jpg`
- Registros do aluno: `Turma > Registros do Aluno > Aluno > Data - Título > arquivo`

Cada professora recebe permissão só na pasta das turmas dela e não vê as outras turmas. A autorização do Google (OAuth) é pedida na primeira vez que ela envia fotos.

**Papéis.**

- **Admin:** os e-mails da lista `ADMIN_EMAILS`, em `js/roles.js`. Vê tudo, gerencia professoras e pode alternar para a visão de professora.
- **Professora:** vê só as turmas liberadas para ela (coleção `professores` no Firestore). O login dela é criado pelo admin com uma senha inicial, que precisa ser trocada no primeiro acesso.

**Desempenho.** As fotos de referência ficam em `alunos_referencia/{id}`, separadas do documento principal do aluno (`alunos/{id}`). Assim as listagens continuam leves no celular. A Galeria usa os dados guardados no Firestore e não consulta o Drive ao vivo.

## Segmentos e turmas

- **Educação Infantil** (código `anosIniciais`): Inf. 1 a Inf. 5, matutino e vespertino.
- **Fundamental 1** (código `fundamental1`): 1º ao 5º ano, por letra, mais as turmas de Integral.

A lista oficial de turmas está em `js/turmas.js`: para adicionar ou remover turmas, é só editar esse arquivo. As pastas raiz de cada segmento estão em `js/drive-config.js`.

## Tecnologias

- HTML, CSS e JavaScript puro, sem framework e sem etapa de build.
- Firebase Authentication e Firestore (SDK via CDN).
- Google Drive API, com Google Identity Services para o OAuth.
- face-api.js (TensorFlow.js) para o reconhecimento facial.
- Firebase Hosting (projeto `photoclass-7b1ba`).

## Estrutura

```
photoclass/
├── *.html                  → uma página por tela (ver tabela acima)
├── css/style.css
├── img/                    → logo e imagens do guia
├── version.json            → versão publicada (usada no aviso de atualização)
└── js/
    ├── firebase-config.js  → conexão com o Firebase
    ├── drive-config.js     → pastas raiz do Drive e cliente OAuth
    ├── drive-upload.js     → envio para o Drive e criação das pastas
    ├── roles.js            → admin / professora e turmas liberadas
    ├── turmas.js           → lista oficial de turmas
    ├── auth.js, dashboard.js, alunos.js, fotos.js, revisao.js,
    │   galeria.js, portfolio.js, professores.js → lógica de cada tela
    ├── aprendizado.js      → novas referências a partir das revisões
    ├── camera.js           → captura de várias fotos pela câmera
    ├── alerta-pendentes.js → aviso de fotos pendentes
    └── version-check.js    → aviso de nova versão
```

## Publicar

```
firebase deploy --only hosting
```

Antes de cada publicação, mude o valor de `"versao"` em `version.json` (por exemplo, para a data do dia). É isso que faz aparecer o aviso de nova versão para quem estiver com o app aberto.

O Hosting publica a pasta inteira. Por isso, `firebase.json` exclui da publicação os arquivos ocultos e os arquivos de anotações locais (`anotacoes*.txt` e `*.local.txt`). Nunca guarde senhas em outros arquivos da pasta.
