# Guia do usuário do KataBox Arch

O KataBox Arch é um aplicativo de desktop para praticar system design. Você coloca componentes de produtos reais (PostgreSQL, Redis, Kafka, NGINX e muitos outros) em um canvas livre, conecta esses componentes e executa uma simulação de tráfego que anima cada requisição. Quando você trabalha em um problema, o app avalia o seu design em relação às metas do problema.

Tudo roda no seu computador, offline. Este guia descreve o visual da versão 1.0 e usa os nomes de botões e abas do app em português do Brasil. Ele também está disponível em [inglês](user-guide.md) e em [espanhol](user-guide.es.md).

## Primeiros passos

1. **Abra o app.** Você chega ao **Início**, com um pequeno sistema em funcionamento. Na primeira vez, o Início oferece um tour: **Começar o tour** reproduz "Olá, tráfego", um exemplo curto que mostra o canvas, uma execução ao vivo e os números em cerca de um minuto e meio. **Agora não** esconde a oferta; o tour continua em **Exemplos**.
2. **Leia uma primeira lição.** Abra **Aprender** na barra da esquerda e pressione **Começar a lição**. Avance com o botão que diz qual é o próximo passo, ou com as setas do teclado, e veja o desenho mudar. Alguns passos perguntam primeiro. **Abrir no Sandbox** dá a você o design da lição, para mudar e executar.
3. **Resolva seu primeiro problema.** Abra **Problemas**, escolha **#1 URL Shortener** (Fácil) e pressione **Começar**. O canvas abre com a aba **Enunciado** à direita. Leia as metas e monte um primeiro design: arraste um **Cliente**, um **Balanceador de carga**, um **Servidor de aplicação** e um **Banco de dados SQL** da **Biblioteca** para o canvas e conecte-os nessa ordem.
4. **Execute.** Escolha um teste no seletor de testes e pressione **Executar**. Veja as requisições circularem: bolas laranja vão, anéis azuis voltam e cruzes vermelhas falharam. A aba **Métricas** tem os números.
5. **Envie.** Pressione **Enviar**. Os **Resultados** mostram todos os testes, inclusive os ocultos, e uma pontuação de 0 a 100. Pressione um teste para vê-lo de novo no seu design: um que falhou começa pouco antes do momento em que deu errado. **O que tentar** tem uma dica. Corrija o design e envie de novo.

## Como se localizar

A barra da esquerda tem as páginas principais: **Início**, **Aprender**, **Problemas**, **Sandbox**, **Guia**, **Exemplos** e **Progresso**, com **Buscar** e **Configurações** embaixo.

**Toda imagem é um sistema de verdade.** Sempre que o app mostra um design, é a mesma imagem viva: peças sólidas, conexões e pequenas bolas que circulam como as requisições circulam. Você pode vê-la de lado (**Iso**) ou de cima (**2D**). Veja [Como ler a imagem](#como-ler-a-imagem).

**Aprender** reúne tudo o que ensina: a lição para continuar, o que espera por você **Hoje** (a kata diária, as revisões, os problemas resolvidos que estão na hora de refazer, o próximo passo da trilha que você segue), **Coloque em prática** (a prática das lições, Faça um sistema crescer, a história, Encontre a falha, Replays de incidentes, Dias de jogo, Exercícios de estimativa), as **Lições** em 13 módulos, as **Trilhas de aprendizado**, os guias de decisão e **Consulte** (o Guia, As peças em ação, Padrões, a Colinha de números e o Glossário).

Algumas páginas abrem a partir de outras:

- **As peças em ação**, **Padrões**, a **Colinha de números** e o **Glossário**: no topo do Guia e em Aprender.
- **Qual eu preciso?** (guias de decisão): na página do Guia.
- **Revisão**, **Trilhas de aprendizado**, **Exercícios de estimativa**, **Encontre a falha**, **Replays de incidentes**, **Dias de jogo**, a **História** e a **Kata diária**: em Aprender.
- **Sala de aula** e **Importar pacote…**: em **Mais**, na página Problemas.
- **Modo entrevista**: **Praticar como entrevista**, ao lado de um problema na página Problemas, ou no Enunciado dele (veja Modo entrevista).
- **Conquistas**: a aba **Conquistas** da página Progresso.

**Busca e comandos.** Pressione **Ctrl+K** em qualquer lugar, ou **Buscar** na barra da esquerda. Digite parte de um nome para ir a uma página, criar, abrir ou salvar um design, abrir um arquivo recente, abrir uma lição, uma tarefa de prática, uma entrada do Guia ou um padrão, adicionar um componente ao canvas, ou mudar o tema ou o idioma. A busca ignora acentos e pontuação.

## Início

O Início tem, de cima para baixo:

- **Um sistema em funcionamento.** **Tráfego normal**, **Um servidor cai** e **Com autoscaling** mudam o que acontece com ele. **Novo design** começa um design em branco, **Ver uma execução** reproduz o primeiro exemplo e **Abrir…** abre um arquivo `.kbarch`. **Buscar qualquer coisa** é a mesma busca do Ctrl+K.
- **O que fazer em seguida**, ao lado dele, quando se aplica:
  - **A sua lição**: a que você deixou aberta, no passo dela, ou a próxima.
  - **Para revisar**: quantas perguntas de quiz que você errou estão para revisão hoje (veja Revisão).
  - **Continuar**: o último problema em que você trabalhou, com uma imagem do seu design.
  - **Próximo recomendado**: se você segue uma trilha de aprendizado, o próximo passo não concluído dela, com o seu avanço ("2 de 9 concluídos"). Se não, o próximo problema que você ainda não resolveu.
  - **Kata diária**: quanto da kata de hoje já está feito (veja Kata diária).
  - **Hora de resolver de novo**: problemas resolvidos que voltaram para uma nova resolução (veja Depois de resolver).
  - **Sequência**: quantos dias seguidos você terminou a kata diária, com uma faixa dos últimos sete dias.
  - **Cálculo de guardanapo**: abre os **Exercícios de estimativa**, com quantos você já fez ("12 de 416 exercícios feitos").
- **Veja como funciona**: até cinco exemplos: o tour da primeira execução até você assisti-lo, depois os exemplos que você ainda não assistiu e então o resto, numa ordem que muda uma vez por dia. **Todos os exemplos** abre a lista completa.
- **Designs recentes**: os arquivos que você abriu ou salvou. **Abrir** reabre um; **Esquecer** o remove da lista (o arquivo em si não é tocado). Um arquivo que foi movido ou excluído mostra "Arquivo não encontrado".

## Problemas

**Problemas** lista 170 problemas embutidos em três áreas. **Essencial** tem 90, em seis conjuntos de 15: Conjunto 1 (#1–#15, de URL Shortener a Online Judge), Conjunto 2 (#16–#30, de Image Thumbnails a Order-Matching Exchange), Conjunto 3 (#31–#45, de Weather API Proxy a Payment Fraud Scoring), Conjunto 4, funcionalidades de produto (#46–#60, de Link Previews a Newsletter to 50 Million Readers), Conjunto 5, plataformas e infraestrutura (#61–#75, de Uptime Checker a Zero-Downtime Schema Migration) e Conjunto 6, escala e resiliência (#76–#90, de Read-Heavy Wiki a Core Banking Ledger Across Regions). **Sistemas de IA** e **Engenharia de dados** têm 40 cada, em dois conjuntos de 20. Os títulos e enunciados dos problemas aparecem em inglês. Cada linha mostra o número, o título, o que o problema ensina, a dificuldade, se você o resolveu, a sua melhor pontuação e quantos exercícios de estimativa você fez para ele.

**Pressione um problema para vê-lo** à direita: uma imagem do seu design (ou, antes de você começar, de um primeiro rascunho que ainda não é bom o bastante), o que ele pede, as metas e os tópicos. **Começar** o abre, assim como Enter e um clique duplo. Em uma janela estreita, a imagem some e um clique abre o problema.

Para filtrar a lista:

- A caixa de busca procura nos títulos, no que eles ensinam e nos temas, em inglês e em espanhol.
- Os botões de dificuldade: **Todos**, **Fácil**, **Médio**, **Difícil**.
- **Tópicos** abre a lista de tópicos (por exemplo `#caching`), agrupados em oito famílias: Escala, Dados, Assíncrono, Confiabilidade, Tempo real, Latência, Custo, e Segurança e abuso. Busque nela e marque quantos quiser: aparece qualquer problema que tenha algum deles. Os tópicos escolhidos aparecem como chips ao lado dos filtros; clique em um chip para removê-lo.
- **Origem** (**Todos**, **Embutidos**, **Pacotes**) aparece quando você instala um pacote de problemas. Os problemas de um pacote têm um selo: "Do pacote <nome>".

No topo da página:

- **Continuar: <título>** reabre o último problema em que você trabalhou.
- **Surpreenda-me** abre um problema que você ainda não resolveu.
- **Escreva o seu** abre os seus próprios problemas (veja Escrever os seus próprios problemas).
- **Mais** tem **Sala de aula** e **Importar pacote…** (veja Pacotes de problemas).

**Desafios de custo.** Alguns problemas têm uma segunda meta, "mesmo SLO, metade do custo" (ou outra fração): passar
em todos os testes com um orçamento mensal menor que o da referência. O desafio abre quando você resolve o problema;
o filtro **Desafio de custo** lista os problemas que têm um, e **Enviar como desafio de custo** avalia o seu design
em relação a ele. Cada desafio é comprovado por um design que o cumpre, e só são oferecidas metas de 80% do custo da
referência ou menos.

Os **Replays de incidentes** (em Aprender e na trilha Incident response) são 20 tipos conhecidos de
incidente, contados de forma simples: veja o design original falhar e depois use **Corrigir** para que ele passe no
incidente, num dia normal e no tremor secundário. Cada replay é uma composição de uma falha comum, não o registro do
incidente de uma empresa.

## Resolvendo um problema

Um problema abre com o mesmo layout do Sandbox, com uma aba **Enunciado** no painel lateral. O seu design é salvo automaticamente como rascunho enquanto você trabalha, então você pode sair e voltar. Você não precisa salvar um arquivo, a menos que queira um.

### O enunciado

A aba **Enunciado** reúne tudo o que o problema diz:

- **A descrição**: o que você está construindo e o que importa.
- **Metas**: **Tráfego de pico**, **Latência p95**, **Latência p99** (só nos problemas que a definem), **Disponibilidade** e **Orçamento** por mês. O link da **Colinha de números** fica ao lado.
- **Estime primeiro**: os exercícios de estimativa do problema, recolhidos até você abrir, com uma contagem como "1 de 2 estimados". Eles nunca afetam a sua pontuação.
- **Pratique como uma entrevista**: inicia o modo entrevista neste problema (só nos problemas embutidos; veja Modo entrevista).
- **Tráfego**: os tipos de requisição e a parcela de cada um na carga.
- **Provedores externos**, nos problemas que chamam um (por exemplo, um provedor de pagamentos): a latência mediana e p99 e o limite de requisições.
- **Testes**: cada teste com nome e duração. Alguns são marcados como **oculto**: você vê o nome, mas não o tráfego nem as falhas, até resolver o problema.
- **Relacionado no KataBox**: temas do Learn e problemas do KataBox que praticam os algoritmos por trás deste. O KataBox é um app separado. Clique em um título para abrir aquela página no KataBox, se ele estiver instalado (no Windows). Se não estiver, o quadro diz "O KataBox não está instalado, então isto não pode ser aberto.". Em outros sistemas ele diz "Abrir o KataBox ainda não é possível neste sistema.".
- **Dicas**: três por problema, liberadas uma de cada vez com **Mostrar a dica 1**, **Mostrar a dica 2** e **Mostrar a dica 3**. Cada uma revela um pouco mais.
- **Solução comentada**: a solução explicada. Ela aparece quando você resolve o problema.

### Executar e Enviar

**Executar** reproduz um teste ao vivo no canvas. Escolha o teste no seletor ao lado de Executar. O seletor lista os testes visíveis; os ocultos só aparecem ali quando você os repete a partir dos Resultados.

**Enviar** avalia o design em todos os testes, inclusive os ocultos. Enquanto trabalha, o botão diz **Avaliando…**. Depois os **Resultados** abrem ao lado do seu design:

- Quantos testes passaram, como "3 de 4 testes aprovados", e quanto o design custa por mês.
- **Testes**: cada teste com um ✓ ou um ✕ e o seu número. **Pressione um para vê-lo** no seu próprio design, inclusive os ocultos. Um teste que falhou começa cerca de dois segundos antes do momento em que deu errado, com a peça que cedeu selecionada. Cada teste que falhou diz qual limite foi rompido e por quanto ("p95 de 1,2 s, acima do limite de 300 ms"). O teste que você está vendo também diz qual peça cedeu e quando ("PostgreSQL saturou a partir de 34 s."), tem **Ver o momento** para ver de novo, e **Todos os números**.
- **O que tentar**, quando um teste falhou: a sua última dica, ou a próxima a liberar.
- **Pontuação**, dividida em **Correção**, **Custo** (o seu contra o da referência) e **Folga de latência**, mais a sua melhor pontuação neste problema.
- **Comparado com a sua execução anterior**, a partir do seu segundo envio do mesmo problema: o veredito de cada teste na **Execução anterior** e **Esta execução**, **O que mudou** no design (peças adicionadas, removidas ou alteradas) e **Onde o custo mudou (por mês)**, uma cascata do custo mensal antigo até o novo. A execução anterior fica só na memória, enquanto o app estiver aberto.
- Quando o problema está resolvido, **Comparar com a referência** também fica aqui.

**Voltar ao design** fecha os Resultados; o botão **Resultados** os traz de volta até você mudar o design. Na primeira vez que você passa em todos os testes, eles dizem "Resolvido! A solução comentada agora está na aba Enunciado.".

### O que um revisor perguntaria?

Depois de enviar, os resultados têm duas abas. **Testes** é o de sempre. **Perguntas** mostra o que um revisor perguntaria sobre o seu design. Uma pergunta nunca muda a sua pontuação, as suas conquistas nem as suas tentativas.

- **Sobre o seu design.** O app desliga suas peças, uma de cada vez e por um tempo, em uma execução à parte em segundo plano. Se requisições falham, trabalho fica sem fazer ou mensagens se perdem, há uma pergunta: "Você tem um só banco de dados. O que acontece se ele cair?" Clique nela e a tela mostra exatamente essa execução com o seu design e os números medidos.
- **Sua resposta.** **Adicionar outra** seleciona a peça para você mudar. **Minha hospedagem faz isso**, **Aceito o risco** e **Esqueci** também são respostas; o app as guarda para este design, e você pode voltar atrás.
- **Sobre o problema.** Duas ou três perguntas que nenhum teste faz: dois pedidos para o último lugar, uma publicação apagada, uma noite com duas vezes duas e meia. Pense primeiro e depois clique em **Ver a resposta**. Os números de uma resposta vêm do enunciado e do design de referência.
- **Antes de resolver** você vê as perguntas, mas não as respostas, os números nem as marcas na tela.
- Não há perguntas em entrevistas, trabalhos atribuídos, exercícios, replays e na história.

### Modo estrito

Com o problema resolvido, os resultados podem oferecer o **Modo estrito**. Cada peça é perdida uma vez, cada uma na sua própria execução: se há uma só, ela cai; se tem várias cópias, perde uma. O seu design precisa sobreviver a todas as perdas, passar nos testes normais e respeitar o orçamento. A lista mostra como cada peça se saiu, e quais foram ignoradas e por quê. Se ele sobrevive a tudo, você ganha a conquista **Modo estrito**. Sua pontuação não muda em nenhum caso. Os problemas para os quais não se conhece um design assim dentro do orçamento não o oferecem.

### Depois de resolver

O Enunciado ganha uma seção **Comparar**:

- **Comparar com a referência** abre o seu design ao lado do design de referência. **Lado a lado** mostra os dois em painéis que dão zoom e se movem juntos; **Sobreposto** desenha a referência em tom claro atrás do seu.
- **Custo vs. latência** mostra cada execução que você enviou (custo mensal contra p95) com os designs de referência e ingênuo, o orçamento e a meta de p95 como linhas e a sua melhor execução marcada. Embaixo à esquerda é melhor: mais barato e mais rápido. Progresso › Histórico tem o mesmo gráfico para qualquer problema.
- **E se…?** lista as reviravoltas do problema. Cada uma muda o problema de um jeito (dez vezes o tráfego, uma região perdida, metade do orçamento, uma regra de dados da UE, a queda de um provedor, um teste mais difícil) e abre com o seu próprio design aceito na tela. Uma reviravolta é um problema próprio: tem seus testes, sua pontuação e suas insígnias.

### Modo entrevista

O modo entrevista transforma um problema em uma entrevista simulada com tempo. Ele não usa IA: a pontuação vem do mesmo avaliador do Enviar e de uma rubrica fixa, então o mesmo design e as mesmas perguntas recebem sempre a mesma pontuação. Com a revisão com IA configurada, você também pode escolher um [entrevistador IA](#entrevistador-ia).

1. **Comece.** Pressione **Praticar como entrevista** ao lado do problema na página Problemas, ou **Pratique como uma entrevista** no Enunciado dele. A página "Entrevista: <título>" abre, com um relógio de 45 minutos no canto.
2. **Pergunte sobre os requisitos.** Em **1. Pergunte sobre os requisitos** você vê onze perguntas que poderia fazer ao entrevistador, como "Quanto tráfego no pico?" ou "Quais cores o app deve usar?". **Perguntar** mostra a resposta, tirada do enunciado. Perguntas que moldam o design valem pontos; as outras custam um pouco, como o tempo gasto com elas custaria em uma entrevista real.
3. **Projete e execute.** **Começar a projetar** leva você ao canvas do problema. Uma barra **Modo entrevista** no topo mostra o relógio e **Concluir e pontuar**. Monte e execute o design como sempre. **Sair** encerra a entrevista sem pontuação.
4. **Leia o balanço.** **Concluir e pontuar** avalia o design em todos os testes, inclusive os ocultos, e abre o **Balanço**: uma **Pontuação** de 0 a 100 e uma linha por item, marcada como **Bom** ou **A melhorar** (perguntas que você não fez, perguntas fora de questão, testes que falharam, custo contra o orçamento, peças-chave que faltam e o tempo usado). **Tentar de novo** começa uma nova entrevista do mesmo problema; **Voltar ao problema** sai.

A rubrica:

| Parte | Pontos | Como se ganha |
| --- | --- | --- |
| Requisitos cobertos | 25 | Na proporção das perguntas que moldam o design que você fez, menos 3 para cada pergunta fora de questão (nunca abaixo de 0). |
| SLOs atendidos (testes aprovados) | 35 | Na proporção dos testes aprovados. |
| Custo contra o orçamento | 20 | Os 20 dentro do orçamento, 10 até 1,5 vez o orçamento, nenhum além disso. |
| Peças-chave presentes | 20 | Na proporção dos componentes-chave do design de referência que o seu design usa. |

O relógio continua correndo depois dos 45 minutos e fica vermelho; o balanço mostra o tempo usado, mas o tempo não muda a pontuação. Uma entrevista não é registrada como envio, então nunca muda a sua melhor pontuação nem se o problema está resolvido. Cada problema em que você conclui uma entrevista conta para a conquista de Entrevistas.

### Resolver de novo

Um problema que você resolve volta para ser resolvido de novo depois de 3 dias, depois de uma semana, três semanas, dois meses e meio ano. O cartão **Hora de resolver de novo** do Início e a lista **Revisões** de Progresso › Visão geral mostram o que está pendente, quanto está atrasado e o que volta em seguida. Cada problema pendente oferece **Do zero** (uma tela vazia) e **Reviravolta: …** (uma das reviravoltas dele, começando do seu próprio design). Conta um envio Aceito no dia certo ou depois, no problema ou em qualquer reviravolta dele; um envio anterior é prática e não muda o calendário. Depois da quinta revisão, o problema se aposenta.

## Como a avaliação funciona

O avaliador é determinístico: o mesmo design sempre recebe o mesmo veredito e a mesma pontuação, em qualquer máquina. Cada teste roda com a sua própria seed fixa, então nenhuma execução tem sorte ou azar.

Antes de qualquer teste rodar, o design é verificado: as regras de conexão, um caminho para cada tipo de requisição e qualquer componente que o problema exija. Se faltar algo, o resultado inteiro é **Design inválido**, com os motivos listados, e a pontuação é 0.

Depois, cada teste recebe um veredito. Vale o primeiro que se aplicar:

1. **Design inválido**: o design viola uma regra.
2. **Requisições descartadas**: requisições demais falharam, ou mensagens se perderam.
3. **SLO violado**: latência p95 acima da meta, disponibilidade abaixo da meta, ou leituras desatualizadas demais.
4. **Acima do orçamento**: o custo mensal (medido no primeiro teste) passa do orçamento.
5. **Aceito**: tudo se manteve.

O problema está resolvido quando todos os testes são **Aceito**.

A pontuação vai até 100:

| Parte | Pontos | Como se ganha |
| --- | --- | --- |
| Correção | 70 | Na proporção dos testes aceitos: 3 de 4 dá 52. |
| Custo | 20 | Nota máxima se você não custar mais que a referência; menos quanto mais você gastar acima dela. Multiplicado pela parcela de testes aceitos. |
| Folga de latência | 10 | Quanto os seus testes aceitos ficam abaixo da meta de p95. Metade da meta ou menos rende os 10. |

Um design que não passa em nada não ganha pontos de custo nem de latência, então um design barato e quebrado não pontua.

Os **testes ocultos** representam o que dá errado em produção: um pico, um nó que cai, uma chave muito acessada. Os Resultados mostram nome, veredito e métricas deles, nunca o tráfego nem o cronograma de falhas.

## O Sandbox

O **Sandbox** é um canvas livre, sem problema associado. Ele tem três áreas: a **Biblioteca** à esquerda, o canvas no meio e o painel lateral à direita, com as abas **Inspecionar** e **Métricas** (e **Enunciado** quando você está resolvendo um problema).

### Adicionando componentes

A **Biblioteca** agrupa as peças em **Clientes e borda**, **Computação**, **Dados**, **Assíncrono** e **Operações**, seguidos de **Zonas e notas**. Os botões do topo mostram um grupo por vez, e **Buscar uma peça** filtra a lista. **«** recolhe a Biblioteca em uma faixa estreita de ícones, e **»** a abre de novo.

- Arraste uma peça para o canvas, ou clique nela (ou selecione-a com o teclado e pressione **Enter**) para adicioná-la no meio da visão.
- Se um componente existe em vários produtos, um seletor pergunta "Qual Cache?" (por exemplo **Redis** ou **Memcached**). Você pode trocar o produto depois no inspetor.
- Cada item tem um botão **Sobre** com uma descrição curta, as variantes, no que ficar de olho e **Abrir no Guia**.
- Um canvas vazio diz **Comece por algo** e oferece três designs pequenos para começar: **Cliente + servidor**, **App web + BD** e **Fila + workers**. Cada um é adicionado ao canvas e editado como qualquer outro.
- Isso funciona em 2D e em Iso.

### Conexões

Aponte para uma peça e arraste do ponto na borda dela até outra peça para conectá-las. O app verifica as regras de conexão enquanto você arrasta e explica uma recusa, por exemplo:

- "Um cliente não pode acessar um armazenamento de dados diretamente. Coloque um serviço no meio."
- "As mensagens só saem de uma fila ou stream por meio de um serviço consumidor."
- "Armazenamentos de dados respondem a consultas; eles não iniciam chamadas."

Quando dois cartões podem ser ligados de mais de uma forma, o seletor **Conectar com** pede o protocolo: **HTTP**, **gRPC**, **WebSocket**, **Consulta**, **Publicar**, **Consumir** ou **Replicar**.

Pelo teclado: selecione um cartão e pressione **C**. Escolha o destino com as setas ou **Tab** e pressione **Enter**. **Esc** cancela.

### O inspetor

Selecione uma peça, uma conexão ou uma zona para editar na aba **Inspecionar**. Em uma peça você pode mudar o **Rótulo**, o **Produto**, quantas **Cópias** existem e as **Propriedades**: tempo de serviço, réplicas de leitura, TTL, memória e assim por diante, conforme o tipo.

Algumas propriedades têm uma marca:

- **citado**: um padrão calibrado tirado de uma fonte citada.
- **estimativa**: um padrão calibrado, um número conservador cuja fonte ainda está sendo confirmada.

Valores sem marca são escolhas de design para você definir. Uma propriedade que você alterou mostra um botão que a devolve ao padrão. **Ler mais** abre a entrada da peça no Guia, e **Remover** tira a peça do design.

Sem nada selecionado, o inspetor mostra o **Nome do design** e a contagem de componentes, conexões, zonas e notas.

### Zonas e notas

- Os quadros **Região** e **Zona de disponibilidade** agrupam cartões. Os cartões dentro de uma zona se movem com ela, e uma zona de disponibilidade pode ficar dentro de uma região.
- **Escalonamento automático** (no grupo Computação) adiciona um quadro **Grupo de autoscaling**. Os cartões de computação dentro dele escalam entre o **Mínimo de instâncias** e o **Máximo de instâncias**, adicionando instâncias quando a utilização fica acima da **Utilização-meta**. Defina a **Política de escalonamento** no inspetor.
- **Nota adesiva**: clique duas vezes para escrever.

### Edição

- **Desfazer** (Ctrl+Z) e **Refazer** (Ctrl+Y ou Ctrl+Shift+Z) ficam na barra de ferramentas.
- **Delete** ou **Backspace** remove a seleção.
- **Alinhar à grade** alinha os cartões a uma grade de 8 px. Segure **Alt** enquanto arrasta para posicionar um cartão livremente. Você também pode definir o alinhamento nas Configurações.
- Os botões de zoom e **Ajustar o design** ficam no canto do canvas. Em 2D também há um minimapa.
- **Novo design**, **Abrir design**, **Importar docker-compose…**, **Salvar como…** e **Alinhar à grade** ficam no menu **⋯** da barra de ferramentas. **Desfazer**, **Refazer**, **Salvar** e **Exportar** têm botões próprios.

### Iso e 2D

Os botões **Iso** e **2D** no canvas giram a imagem. É o mesmo design, e você pode editá-lo nos dois:

- **2D** mostra o design de cima, com o minimapa. É aqui que você seleciona várias peças arrastando uma caixa, redimensiona zonas e escreve notas.
- **Iso** mostra o design de lado. Aqui você também pode adicionar, mover, conectar e remover peças. Arraste o chão para mover a visão e use a roda do mouse para dar zoom.

**Os sistemas abrem em** (Configurações › Aparência) escolhe a visualização em que um design abre: **2D**, **Iso** ou **A última usada**.

### Como ler a imagem

- **Uma bola laranja** é uma requisição. **Um anel azul** é a resposta dela. **Uma cruz vermelha** é uma requisição que falhou. **Uma cápsula verde** é uma mensagem: ninguém espera por ela. **Um quadrado violeta** é uma cópia de dados. A legenda embaixo da imagem dá o nome dos que aparecem neste design.
- **A barra embaixo de uma peça** diz o quanto ela está ocupada. A partir de 85%, as requisições começam a esperar, e a peça fica vermelha quando está sobrecarregada.
- **Uma peça cinza e escura marcada "fora do ar"** caiu: nada passa por ela.
- **Uma pilha** são várias cópias da mesma peça. A partir de cinco, um número diz quantas são.
- O trabalho que espera em uma fila forma uma linha em cima dela.

Quando não há execução, algumas bolas mostram para onde as requisições vão. Só uma execução, ou a verificação descrita abaixo, mostra a carga.

### Verificar enquanto você edita

No Sandbox e nos problemas, o app testa um dia normal cerca de um segundo depois de cada mudança e mostra o quanto cada peça está ocupada. Ele diz **o que falha primeiro** embaixo do canvas, por exemplo "Se Banco de dados SQL cair, nada assume o lugar", e pode oferecer uma correção, como **Adicionar uma réplica**. **Desfazer** reverte a correção, e o ✕ oculta a dica.

Ele não diz nada em uma entrevista, em um desafio de custo que você ainda não cumpriu ou em uma tarefa de turma, onde uma dica entregaria parte da resposta. **Verificar enquanto você edita**, em Configurações › Canvas, desliga isso.

## Execuções ao vivo

Uma execução ao vivo anima cada requisição pelo seu design, em tempo simulado.

**Iniciar uma execução.** No Sandbox, escolha o **Tráfego** (**Tráfego normal**, **Pico ×4** ou **Derrubar um nó aos 20 s**) e pressione **Executar**. Em um problema, escolha um teste. Quando ela termina, **Executar de novo** começa outra vez. Uma execução no Sandbox dura 60 segundos, a menos que você mude a **Duração da execução** em Configurações › Simulação; os testes dos problemas mantêm a própria duração.

**O painel embaixo do canvas** diz em uma linha como vai a execução ("PostgreSQL está perto do limite"), desenha a latência segundo a segundo com o limite do problema e tem **Pausar** e **Retomar**, o relógio simulado ("12.0 s de 60 s"), uma barra de navegação e a **Velocidade** (de 0,25× a 8×). Marcas na barra mostram falhas, com uma dica como "Uma peça cai aos 20 s". Arrastar a barra pula para aquele momento e pausa ali; como a execução é determinística, você vê exatamente o que aconteceu.

**E se.** Durante uma execução, os botões sobre o canvas a quebram de propósito. Eles agem sobre a peça que você selecionar, ou sobre uma que o app escolhe:

- **(peça) cai**
- **(peça) fica devagar**: 200 ms a mais por requisição, por 10 s
- **(peça) se esvazia**, para um Cache ou uma CDN
- **Três vezes o tráfego**, por 10 s

**Parar** encerra a execução. Se você editar o design durante uma execução, o app começa uma nova execução do design editado com a mesma seed e o mesmo tráfego.

**A aba Métricas** mostra as **Metas** (cada número em relação à meta do problema), o que vale **Agora** (**A mais lenta de cada 20**, que é a latência p95, **Requisições com falha**, **Requisições por segundo** e **Custo por mês**), **O que está acontecendo** em palavras e as **Peças mais ocupadas**. Alguns designs mostram também **Latência p99**, **Disponibilidade**, **Leituras desatualizadas** ou **Novas tentativas**. Com tráfego pesado, o simulador acompanha só uma parte das requisições e escala as contagens de volta; a aba avisa quando isso acontece.

**Encontrar o ponto de ruptura** aumenta o tráfego em execuções de 20 segundos até o design quebrar, ou seja, p95 acima de 200 ms ou mais de 1% de erros. Ele informa quanto o design aguenta ("Aguenta cerca de 9.600 req/s (2,4× o tráfego dos clientes)") e qual cartão cede primeiro. Se você mudar o design depois, execute de novo.

**Visão de sequência.** **Sequência** (nos controles de execução, e num passo de exemplo que executa algo) mostra o caminho de uma requisição pelo design: as peças lado a lado, a requisição que vai em laranja, a resposta que volta em pontos azuis, as mensagens em verde e uma barra grossa com o tempo de que cada peça precisou. Ele repete a execução escolhida (o tráfego do Sandbox ou o teste de um problema) e mostra a primeira requisição de cada tipo que deu certo, com tempos médios da execução inteira. Escolha um **Tipo de requisição** quando houver vários. Os mesmos passos aparecem em palavras.

## Arquivos e exportação

Os designs são salvos como arquivos `.kbarch`. As ações de arquivo ficam na barra de ferramentas (ou no menu **⋯** dela), na paleta de comandos e no teclado:

- **Novo design** (Ctrl+N), **Abrir design** (Ctrl+O), **Salvar** (Ctrl+S), **Salvar como…** (Ctrl+Shift+S).
- O nome do arquivo fica embaixo do nome do design; um ponto indica alterações não salvas.
- Se você fechar a janela ou abrir outro design com alterações não salvas, o app pergunta **Salvar suas alterações?** com **Salvar**, **Não salvar** e **Cancelar**.

**Importar docker-compose…** (barra de ferramentas ou paleta de comandos) transforma um `docker-compose.yml` em um novo design, ainda não salvo:

- Os serviços viram cartões de acordo com a imagem: PostgreSQL, MySQL/MariaDB, Redis/Valkey, Memcached, NGINX, HAProxy, Kafka/Redpanda, RabbitMQ, Elasticsearch, OpenSearch, MongoDB e Cassandra/Scylla. Qualquer outra coisa vira um Servidor de aplicação, e o resumo diz quais foram supostos.
- `deploy.replicas` define as instâncias do cartão (no máximo 64; um número maior é limitado e listado).
- `depends_on` e `links` viram conexões, com um protocolo que as regras de conexão permitem. Uma dependência que as regras não permitem, ou uma para um serviço que não está no arquivo, é listada em vez de desenhada.
- Arquivos com mais de 1 MB, com mais de 200 serviços ou com YAML feito para explodir (aliases ou níveis demais) são recusados.

O menu **Exportar** na barra de ferramentas transforma o design em:

- **Documento de design (Markdown)…** e **Documento de design (PDF)…**: o design como um documento para guardar ou compartilhar: os diagramas 2D e isométrico, os requisitos e metas, o que ele mediu em cada teste (com o gráfico de custo vs. latência), quanto custa cada cartão, os trade-offs e os riscos em aberto (testes que falharam, cartões acima de 80% de ocupação, pontos únicos de falha). Em Markdown, as imagens são salvas como arquivos SVG ao lado do documento.
- **Copiar como Mermaid** e **Salvar como Mermaid…**: um diagrama Mermaid que você pode colar em documentos Markdown.
- **Copiar link de compartilhamento**: um link que contém o design inteiro (veja abaixo).
- **Salvar como imagem PNG…**: o design como você o vê, na visualização e no tema da tela. **Salvar como imagem SVG…**: um desenho em linhas dele, que continua nítido em qualquer tamanho.
- **Salvar animação (WebM)…**: um vídeo da execução, com as requisições em movimento, a carga de cada cartão e uma
  linha com o tempo, o p95, a vazão e os erros. Escolha um início e uma duração (até 60 s); a gravação é em tempo real,
  então mantenha a janela aberta. Usa a visualização da tela e mostra o tráfego do Sandbox, ou o teste do problema que Executar está reproduzindo.
- Nos **Resultados**, um teste que falhou e que você está vendo tem **Exportar replay**: o mesmo vídeo da parte que ele
  reproduz, inclusive em testes ocultos (nada antes do início do replay é mostrado).

**Links de compartilhamento e o visualizador web.** **Copiar link de compartilhamento** coloca um link na área de transferência. O design vai comprimido dentro do próprio link, depois do `#`, então nunca é enviado a lugar nenhum. Um design grande demais para um link é recusado com "Este design é grande demais para um link. Compartilhe o arquivo .kbarch.". O link abre no visualizador web do KataBox Arch, uma página somente leitura que mostra o design em 2D ou Iso e o executa com os tráfegos predefinidos do Sandbox, usando o mesmo simulador dentro do navegador. Ela também tem **Baixar .kbarch** e uma galeria com os designs dos exemplos. O visualizador abre designs de até 150 cartões. Os links funcionam quando o site do visualizador estiver publicado; até lá eles não levam a lugar nenhum, e o jeito de passar um design adiante é compartilhar o arquivo `.kbarch`.

**Editar no visualizador web.** A visão **Editar** do visualizador tem a biblioteca, a tela e o inspetor, como o Sandbox, com Desfazer e Refazer. Nada é salvo: o design editado vive na página até você usar **Copiar link de compartilhamento** (um link novo, que também aparece na barra de endereço) ou **Baixar .kbarch**. Executar roda o design editado.

**Soltar para abrir.** Solte um arquivo `.kbarch` em qualquer lugar da janela para abri-lo. Ele abre como design não salvo (Salvar pergunta onde) e antes pergunta se o design atual tem alterações não salvas. Outros arquivos são recusados.

**Links que abrem o app.** `katabox-arch://problem/url-shortener` abre esse problema e `katabox-arch://lesson/hello-traffic` esse exemplo, a partir de um navegador, um documento ou um chat. Os instaladores registram esses links para o seu usuário do Windows e os removem na desinstalação. Se o app já estiver aberto, o link abre nele. Qualquer outro link é ignorado.

## Aprendendo: o Guia, os padrões e o glossário

### O Guia de componentes

O **Guia** tem uma entrada para cada um dos 42 tipos de componente, com uma contagem de quantas você leu. **Comece por estas seis** mostra as peças que quase todo design usa, em um só sistema. Busque com palavras como "cache", "fan-out" ou "replicação". **As peças em ação** mostra como doze peças se comportam: um balanceador de carga que desvia de um servidor caído, uma fila que cresce, e assim por diante. O texto das entradas aparece em inglês por enquanto.

Uma entrada cobre **O que faz**, **Use quando**, **Dispense quando**, **No simulador** (os números do próprio simulador para cada produto; com mais de três produtos, uma linha por número, e um número que todos compartilham aparece uma vez), **O que não é simulado**, **Armadilhas comuns**, **Trade-offs**, **Os produtos comparados** (um ✓ ou um ✕ marca as linhas de sim ou não), **Pratique** (problemas que o usam, com suas peças), **Funciona com**, uma **Dica de entrevista** e **Fontes**. **Marcar como lido** registra a entrada como lida.

Toda entrada abre com um **cartão de conceito**: uma lição curta sobre aquela peça, logo no topo da página. Os botões sobre a imagem são os passos dela, e **Experimente você mesmo** copia o design do passo para o Sandbox. Depois vêm **O que você pode ajustar** e **Qual produto?**, um produto por vez ou **Lado a lado**.

Cada entrada termina com uma **Verificação rápida** de três perguntas. Uma pergunta errada volta para revisão (veja Revisão).

**Lições sobre isto** lista as lições que usam a peça.

**Relacionado no KataBox**, nas entradas, nos padrões e nos problemas, lista temas e problemas do KataBox; clique em um para abri-lo no KataBox (veja O enunciado).

Você também chega ao Guia pelo canvas: **Abrir no Guia** no painel Sobre da Biblioteca e **Ler mais** no inspetor.

**Imprimir** (no Guia, em cada entrada e padrão e em cada trilha de aprendizado) salva uma cópia em papel: **Salvar como PDF…** (Windows) ou **Salvar HTML pronto para impressão…** (em qualquer sistema; abra-o em um navegador para imprimir). O Guia inteiro é impresso com uma entrada por página e depois o glossário; um padrão inclui a imagem do modelo; uma trilha lista o que ela cobre, com as entradas do Guia e os padrões. Se não for possível gerar um PDF, o app oferece o HTML no lugar.

### Padrões

Os **Padrões** são formatos comprovados para problemas comuns: Backpressure, Cache-aside, Circuit breaker, CQRS, Fan-out, Transactional outbox, Rate limiting, Read replicas, Saga e Sharding (os nomes e textos aparecem em inglês por enquanto). Cada um explica **O problema** e **Como funciona**, mostra **O modelo** e termina com uma verificação rápida. **Inserir no Sandbox** adiciona os cartões do modelo ao design que você está editando, no meio da visão; um desfazer os remove.

### Guias de decisão

Em **Qual eu preciso?**, na página do Guia, você encontra doze fluxos curtos de perguntas: Cache ou CDN?, Balanceador de carga ou API gateway?, Monolito ou serviços?, Polling ou conexão aberta?, Fan-out por push ou por pull?, Fila, stream ou pub/sub?, Réplicas ou partições?, Servidores ou funções?, SQL ou NoSQL?, Consistência forte ou eventual?, Síncrono ou assíncrono? e Modelo próprio ou hospedado? Responda uma pergunta de cada vez e o guia termina no componente a usar (**Use**), com um link para a entrada dele no Guia e os **Problemas que o usam**. **Recomeçar** reinicia o guia.

### Glossário

O **Glossário** define os termos que o app usa, como p95, e você pode buscar nele. Nos enunciados, dicas, soluções comentadas, entradas do Guia, padrões e legendas dos exemplos, o primeiro uso de cada termo do glossário aparece sublinhado com pontos: passe o mouse sobre ele (ou chegue até ele pelo teclado) para ver a definição, ou clique para abrir o Glossário naquele termo.

## Lições

**Aprender › Lições** tem 80 lições curtas em 13 módulos, de uma só requisição até um sistema em três regiões. Os textos das lições e da prática estão em inglês e espanhol; com o app em português, aparecem em inglês. Abra um módulo para ver as lições como cartões, cada um com um pequeno desenho vivo e até onde você chegou. Leia na ordem que quiser.

- **O desenho muda a cada passo.** Pressione o botão que diz qual é o próximo passo, ou use as setas **esquerda** e **direita**. **Espaço** pausa o desenho. Aponte para uma peça para ver o nome dela e clique para ler o que é e abri-la no Guia. **Iso** e **2D** mudam a visão.
- **Alguns passos perguntam primeiro.** Escolha uma resposta (ou pressione **1**, **2** ou **3**) e a explicação vem depois.
- **Os números** do topo foram medidos pelo simulador. **Abrir no Sandbox** abre o design de onde eles vêm, com o tráfego dele, como um design novo não salvo.
- **Resumo** tem a lição inteira em uma página: cada passo em uma linha, os números e para que serve. **Perguntas** faz algumas perguntas. A que você errar volta amanhã na **Revisão**.
- **O desenho em palavras** diz em texto o que o desenho mostra.

Uma lição lembra em que passo você estava. As lições e a prática nunca mudam uma pontuação, uma sequência ou o que conta como resolvido.

### A prática das lições

- **Resolva o incidente:** um sistema está com problemas. Tente uma mudança e o desenho mostra o que ela faz, também quando não ajuda.
- **Ache o ponto fraco:** tudo parece saudável e uma peça não está. Aponte para ela no desenho e escolha o que mudar.
- **Complete o design:** um lugar está vazio. Escolha a peça que vai ali.
- **Revisão rápida:** oito perguntas sobre um módulo, cada vez em outra ordem.

### Faça um sistema crescer

Dezesseis sistemas completos, como um encurtador de links, um chat ou um site de hotéis, em cinco tamanhos. Arraste o controle, ou pressione o botão, e as peças chegam, mudam de lugar ou saem. O texto diz por quê, e o que pode esperar. **Abrir no Sandbox** dá a você o design daquele tamanho.

## Praticando: exemplos, exercícios e trilhas

### Exemplos

**Exemplos** reúne 37 percursos animados: histórias curtas que montam um design passo a passo. Elas tratam de cache, filas, chaves muito acessadas, novas tentativas, failover, pagamentos idempotentes, limites de taxa, busca, fan-out, servir modelos e mais. "Olá, tráfego" é o tour da primeira execução. Cada cartão da lista mostra o primeiro design do exemplo, o número de passos, um resumo e a marca **Assistido** quando você o assistiu até o fim.

Para filtrar a lista, escolha **Todos** ou uma trilha (cada chip mostra quantos exemplos ela tem), digite em **Buscar exemplos…** ou marque **Não assistidos**. Os filtros ficam no endereço da página, então voltar a ela os mantém.

Em um exemplo:

- Cada passo carrega um design, foca nos cartões que importam e escurece o resto, e pode reproduzir tráfego ao vivo. Uma legenda explica o passo; os termos do glossário aparecem sublinhados (veja Glossário).
- Os cartões no topo mostram o número de que o passo trata, como a latência p95, a taxa de erro ou o custo por mês, com o valor anterior à mudança e a meta, e a peça mais ocupada ("Com mais carga: PostgreSQL").
- **Anterior**, o botão de próximo passo (ele diz qual é o próximo passo; no último diz **Fim**), os pontos dos passos e as setas **esquerda** e **direita** do teclado movem você entre os passos. **Repetir o passo** reproduz o passo atual de novo.
- Os botões **Iso** e **2D** mudam a visualização.
- **Experimente você mesmo** copia o design do passo atual para o Sandbox como "<título> (minha cópia)".
- **Teste seus conhecimentos**, ao lado do título do exemplo, abre a **Revisão do exemplo**: duas perguntas sobre o exemplo. O botão se destaca quando você chega ao último passo. Uma pergunta errada volta para revisão (veja Revisão).

Um exemplo conta como concluído quando você o reproduz até o último passo. Os exemplos concluídos contam nas trilhas de aprendizado e para a conquista de Exemplos.

### Colinha de números

Velocidades e tamanhos aproximados para estimativas: memória, armazenamento e bancos de dados, rede, servidores, tamanhos, tempo e tráfego. São ordens de grandeza, não benchmarks. Os valores marcados como do próprio simulador são os que o simulador usa, então as suas estimativas e as execuções dele batem.

### Cartões de números

A tela inicial mostra um baralho diário de cartões da cola de números: "quanto é, mais ou menos…?" com quatro respostas. Um cartão que você erra volta mais cedo, pela mesma fila de revisão das perguntas. Cada cartão leva aos exercícios de estimativa que usam o seu número.

### Kata diária

Cada dia traz um problema, uma reviravolta de outro problema e um exercício de estimativa, os mesmos para todos no mesmo dia. Abra **Kata diária** pelo Início ou pela paleta de comandos. Uma parte fica pronta com um envio Aceito naquele dia (problema ou reviravolta) ou com uma estimativa dentro da faixa; quando as três estão prontas, o dia conta para a sua **sequência**.

**Iniciar o relógio** cronometra a kata inteira (a meta é 60 minutos). O relógio continua correndo enquanto você resolve e aparece como uma etiqueta no canto de cada página; quando a kata fica pronta o tempo é guardado e a página mostra o seu melhor. O relógio dura até você fechar o app.

### Exercícios de estimativa

Prática de conta de guardanapo para cada problema. Abra **Exercícios de estimativa** pela paleta de comandos ou pelo cartão **Cálculo de guardanapo** do Início. Escolha um **Problema** (ou pressione **Exercício aleatório**) e calcule o número. As perguntas e soluções aparecem em inglês por enquanto.

- Digite o valor na caixa de resposta ou arraste o controle deslizante ao lado. O controle usa escala logarítmica, de 0,1 a um trilhão, então cada trecho vale dez vezes o anterior; ele preenche a caixa com um número redondo.
- Pressione **Verificar**. Qualquer valor dentro da faixa do exercício conta como feito. Se não, o app diz se você ficou alto ou baixo demais mas na ordem de grandeza certa, ou se errou por mais de dez vezes.
- O resultado mostra **A resposta:**, como a sua estimativa se compara ("Sua estimativa foi ×2,3 a resposta." ou "1/4") e uma barra de 1/100 a ×100, com **exata** no meio, que marca onde a sua estimativa caiu.
- Uma solução detalhada mostra um caminho até a resposta, um passo de cada vez: **Próximo passo (2 de 5)** mostra o seguinte e **Mostrar todos os passos** mostra todos.
- **Tentar de novo** limpa o exercício.
- **Com relógio: 90 s cada** dá a cada exercício uma contagem regressiva. No zero, o exercício fecha sem resposta (nenhuma é guardada nem mostrada); **Tentar de novo** começa um relógio novo.

A página conta os exercícios que você fez, assim como o Início e o Progresso. Os mesmos exercícios aparecem na seção **Estime primeiro** de cada problema. Eles nunca afetam a sua pontuação.

### Encontre a falha

Treze designs que parecem bons e passam em um dia normal, mas cada um tem uma falha que um teste expõe. Em dez deles você abre o editor, executa o design, encontra a falha, corrige e envia até que todos os testes passem.

Três começam com **Qual delas?**: há uma peça do design que não pode ser perdida. Escolha-a na imagem ou na lista, e o app a desliga e mostra quanto falha. Quando a encontrar, conserte com o botão ou você mesmo no editor. **Começar de novo** esquece as suas escolhas.

Depois de corrigido um exercício, a explicação e a correção de referência aparecem no enunciado.

### Trilhas de aprendizado

As **Trilhas de aprendizado** são oito percursos ordenados: Foundations, Async systems, Data at scale, Reliability, Real-time, Incident response, AI systems e Data engineering (os nomes aparecem em inglês por enquanto). Cada uma mistura exemplos, entradas do Guia, cartões de conceito, padrões, problemas, replays de incidentes, exercícios de estimativa e de Encontre a falha, e quizzes. O progresso vem do que você já fez em qualquer parte do app. Pressione **Seguir esta trilha** e o Início e Aprender mostram o próximo passo da trilha.

## Modo história

**De 100 usuários a 100 milhões** faz um encurtador de links crescer ao longo de oito capítulos: um fim de semana de lançamento, o primeiro artigo, os links quentes, um milhão de usuários, uma região perdida, clientes europeus, uma semana viral e cem milhões de usuários. A página **História** (em Aprender) mostra um capítulo por vez com o seu sistema; **Arraste para crescer** percorre os capítulos. Um capítulo a que você ainda não chegou mostra um desenho do tamanho dele, com o aviso de que não é uma solução.

- Um capítulo abre quando você resolve o anterior e começa do seu próprio design dele: o que você construiu continua com você, pontos fracos incluídos.
- Antes de cada capítulo há um exemplo curto e, depois, um dia de jogo.
- Cada capítulo testa a sua própria mudança (mais tráfego, uma região perdida, uma regra nova), com o seu próprio orçamento.

## Dias de jogo

Um dia de jogo coloca você de plantão. Escolha um simulado na página **Dias de jogo** (em Aprender), leia o briefing e comece o plantão.

- Algo falha em um momento que você não sabe. **O sistema sob seus cuidados** mostra a falha enquanto ela acontece; o painel desenha a taxa de erros, o p95 e as requisições enquanto o relógio corre, com a peça mais ocupada de cada tipo; os **Alertas** disparam quando uma métrica cruza a sua linha.
- O **runbook** diz o que observar e o que cada ação faz. As **Mitigações** são as ações disponíveis: reverter, reiniciar, fazer failover, mudar para uma alternativa, adicionar instâncias, descartar tráfego. Algumas não ajudam.
- Pause quando quiser e avance de 1× a 8×. Uma ação vale a partir do segundo em que você a toma.
- No fim você recebe uma pontuação de 0 a 100 (tempo até agir 25, tempo até se recuperar 35, requisições que falharam ou foram recusadas 30, custo 10) e uma linha do tempo: quando o incidente começou, os alertas, as suas ações e a recuperação. As partidas anteriores repetem de forma exata.

## Revisão

Cada entrada do Guia e cada padrão terminam com três perguntas de quiz, cada exemplo tem uma revisão de duas perguntas e cada lição tem as suas próprias perguntas. Uma pergunta que você acerta de primeira nunca volta. Uma pergunta que você erra entra em uma pequena fila de revisão:

- Ela fica para revisão no dia seguinte.
- Cada vez que você acerta na revisão, ela volta mais tarde: depois de 1, depois 3, depois 7, depois 21 dias. Acertou de novo depois do intervalo de 21 dias, ela sai da fila.
- Se você errar na revisão, ela recomeça e fica para o dia seguinte.

Quando há perguntas pendentes, o Início e Aprender mostram **Para revisar**. Abra e responda as perguntas uma a uma com **Próxima pergunta** e **Concluir**. As perguntas com mais erros vêm primeiro. Em um dia sem nada pendente, a página diz "Nada para revisar hoje".

## Progresso

A página **Progresso** tem três abas. A aba escolhida fica no endereço da página.

**Visão geral**, para os problemas embutidos:

- **Sua cidade**: cada problema tem um terreno, e resolvê-lo ergue um prédio. Problemas mais difíceis dão prédios mais altos; os laranja estão na hora de refazer. Aponte para um para ver o nome e pressione-o para abrir o problema. **O mesmo em uma lista** diz tudo em palavras.
- **Grupos de problemas**: quantos você resolveu em cada área e em cada dificuldade.
- **Desafios de custo**: uma moeda para cada desafio aprovado, do total; a sua sequência; e quantos exercícios de estimativa você fez ("12 de 416 estimativas feitas").
- **Tags mais fortes e mais fracas**: os temas em que você resolveu a maior e a menor parcela dos problemas (só temas com pelo menos três problemas).
- **Lições e prática**: quantas lições, tarefas e sistemas que crescem você terminou. Eles não erguem prédios.

**Conquistas**: veja abaixo.

**Histórico**: seus envios mais recentes (cada um com o veredito, a pontuação e a hora), as lições que você terminou, os exemplos que você assistiu até o fim e os problemas em que fez uma entrevista, do mais recente ao mais antigo. Cada um leva ao problema, à lição, ao exemplo ou à entrevista.

As outras páginas também mantêm as próprias contagens: o Guia e os Padrões contam as páginas lidas, e as Trilhas de aprendizado, Encontre a falha e os Replays de incidentes contam o que você fez.

### Conquistas

As conquistas são calculadas neste computador a partir do seu progresso, toda vez que você abre a página. Nada é guardado para elas e nada é enviado a lugar nenhum. Cada conquista tem três níveis: **Primeiro passo**, **Metade** e **Completo**. Uma conquista que você ainda não obteve mostra o quanto falta ("3 / 19"); as obtidas aparecem primeiro.

| Conquista | Primeiro passo | Metade | Completo |
| --- | --- | --- | --- |
| **Área Essencial**, **Área Sistemas de IA**, **Área Engenharia de dados** | 1 problema resolvido | metade da área | a área inteira |
| **Desafios de custo** | 1 desafio aprovado | metade deles | todos |
| **Replays de incidentes** | 1 replay corrigido | metade deles | todos |
| **Exemplos** | 1 exemplo reproduzido até o fim | metade deles | todos |
| **Estimativa** | 10 exercícios feitos | metade deles | todos |
| **Entrevistas** | 1 problema entrevistado | 5 problemas | 20 problemas |
| **Modo estrito** | 1 problema superado | metade deles | todos |

Problemas de pacotes não contam para as conquistas.

## Revisão com IA (opcional)

A revisão com IA fica desligada até você ligá-la. Quando ligada, um modelo de IA dá uma opinião sobre o seu design: o que está fraco e por quê, o que perguntar em seguida e como uma requisição percorre o sistema. Ele também pode entrevistar você. Usa o provedor que você escolher, com a sua própria chave ou com um modelo no seu computador, e só envia algo quando você aperta um botão. **Ele nunca muda uma nota**: a avaliação continua com o juiz determinístico, e todo painel de IA diz isso.

### Configurar

Abra **Configurações › IA** e escolha um **Provedor**.

**Anthropic** (modelos Claude, pagos por uso):

1. Crie uma chave de API em console.anthropic.com. O uso da API da Anthropic é pré-pago e cobrado pela Anthropic, à parte de qualquer assinatura do Claude.
2. Em Configurações › IA escolha **Anthropic** e um **Modelo**: Sonnet 5.5 (equilibrado, o padrão), Haiku 5.5 (o mais barato), Opus 5.5 (o mais profundo) ou um **Id de modelo próprio**.
3. Aperte **Definir chave**, cole a chave e aperte **Salvar**. A chave vai direto para o chaveiro do sistema (o Gerenciador de Credenciais do Windows): o app nunca a mostra de novo, nunca a grava no seu banco de dados e só a envia para a Anthropic.
4. Aperte **Testar conexão**. Ele lista os modelos que a sua chave pode usar, sem gastar tokens.

**Um modelo no seu computador** (grátis; nada sai do seu computador):

1. Instale o [Ollama](https://ollama.com) (ou o LM Studio) e baixe um modelo, por exemplo `ollama pull llama3.1`. Deixe-o rodando.
2. Em Configurações › IA escolha **Compatível com OpenAI** e o servidor **Ollama (este computador)**. A URL do servidor fica `http://localhost:11434/v1`. Não precisa de chave.
3. Aperte **Testar conexão** e escolha um modelo em **Modelos no servidor**.

**Compatível com OpenAI** também funciona com LM Studio, OpenAI ou qualquer servidor que fale a mesma API (**URL própria**). A URL precisa usar `https`, exceto neste computador (`localhost`). Modelos locais pequenos às vezes não seguem o formato de resposta; o painel avisa e sugere um modelo mais forte.

Escolha **Desligada** para desligar de novo. Sua chave e seu histórico ficam até você removê-los.

### Revisar meu design

**Revisar meu design** fica na barra de ferramentas de um problema e do Sandbox, e no diálogo de resultados depois de um envio. Num problema, revisa o seu último envio (até haver um, diz **Envie o design primeiro**); no Sandbox, execute o design antes (**Execute o design primeiro**).

1. Na primeira vez, uma **prévia** mostra exatamente o que será enviado (o corpo da requisição), para onde vai, o modelo, uma estimativa de tokens e, com a Anthropic, o máximo que pode custar. **Enviar** envia; **Cancelar** não envia nada. **Não mostrar esta prévia de novo** a pula daí em diante, em todos os recursos de IA (Configurações › IA › **Mostrar a prévia da solicitação de novo** a traz de volta).
2. Enquanto espera, você pode **Cancelar**.
3. A revisão traz um resumo, pontos fortes, problemas por gravidade, cada um com os cartões a que se refere (clique numa etiqueta para achar o cartão no canvas) e às vezes um link para a armadilha correspondente do Guia, uma **opinião da IA** em quatro áreas (escalabilidade, confiabilidade, custo, simplicidade, de 1 a 5), trade-offs e três perguntas que um entrevistador faria. Cada pergunta abre uma conversa curta (até seis turnos) onde você pode responder ou perguntar de volta.

Como a revisão de um problema lê o envio, ela pode citar os testes em que você falhou; dos testes ocultos só vão o nome e o veredito. No Sandbox ela abre ao lado do canvas e lê os números do painel de execução. A revisão fica salva: reabri-la para o mesmo design a mostra sem nova requisição (**Revisar de novo** pede outra). Depois que você muda o design, o painel avisa que a revisão é de uma versão anterior.

### Explicar meu design

**Explicar** (ao lado de Revisar) funciona sem execução. Traz uma visão geral, um passo a passo por tipo de requisição que você percorre com **Passo anterior** e **Próximo passo** (cada passo marca seus cartões no canvas), o que acontece no pico (marcado **Estimativa (ainda sem execução)** ou **Da última execução**) e até três pontos de atenção. **Ver na visualização de sequência** abre a visualização de sequência nesse tipo de requisição com os saltos do passo marcados.

### Entrevistador IA

Com a IA configurada, **Pratique como uma entrevista** pergunta como você quer praticar: a **Entrevista clássica** (descrita acima, sem IA) ou o **Entrevistador IA**. **Entrevista com IA aleatória** escolhe um problema do Set 1 ou 2.

1. O cartão inicial explica como funciona e o que cada resposta envia. **Começar a entrevista com IA** e depois **Começar**.
2. A entrevista acontece na página do problema. Uma barra mostra as fases (Requisitos 5 min, Estimativas 5, Design 20, Aprofundamento 10, Encerramento 5), o tempo restante, as perguntas (até 40), **Pausar**, **Enviar o design** e **Sair**. O chat fica ao lado do canvas; quando o entrevistador aponta um cartão, o cartão é marcado.
3. Responda no chat e monte o design enquanto conversa. **Pausar** para o relógio (em pausa não dá para enviar mensagens); as pausas aparecem no relatório.
4. Quando o entrevistador terminar, ou acabarem o tempo ou as perguntas, aperte **Enviar o design**. O juiz dá a nota exatamente como em Enviar, e a IA escreve um relatório. O resultado mostra **Juiz (sua nota)** e **Entrevistador IA (opinião)** lado a lado: notas por fase, a opinião em quatro áreas, pontos fortes e o que praticar em seguida, com links para o Guia, lições ou problemas.

Progresso › Histórico lista as suas entrevistas com IA; uma não terminada aparece **Em andamento** e pode ser retomada.

### Quanto custa e o que é enviado

- **Enviado, só quando você aperta um botão:** o enunciado do problema, o design (cartões, configurações, conexões, zonas e notas; sem posições, nomes de arquivo ou caminhos) e, quando houver, os últimos resultados. Numa entrevista, também a conversa até ali. Nunca a sua chave no corpo, seus outros problemas, seu histórico ou nada sobre o seu computador.
- **Para quem:** só para o provedor que você escolheu em Configurações › IA. Com um modelo no seu computador, nada sai dele.
- **Custo:** com a Anthropic, a prévia mostra o máximo que uma requisição pode custar, e o painel mostra depois os tokens e o custo. Configurações › IA › **Tokens usados até agora** soma tudo por modelo. Uma revisão são alguns milhares de tokens; uma entrevista com IA envia o design a cada resposta, então custa mais.
- **Seus dados:** revisões, conversas e entrevistas com IA ficam salvas no seu computador, vão nas exportações de progresso e nos backups, e **Limpar histórico de IA** as apaga (a chave e o contador de tokens ficam). Arquivos `.kbarch` e links de compartilhamento nunca levam dados de IA.

## Configurações

A lista à esquerda abre uma seção por vez: **Aparência**, **Canvas**, **Simulação**, **IA**, **Idioma**, **Pacotes de problemas**, **Dados** e **Sobre**. **Buscar configurações…** encontra uma configuração em qualquer seção: enquanto você digita, só aparecem as seções e as configurações que correspondem.

**Aparência**

- **Tema**: **Papel** (claro), **Tinta** (escuro), **Planta** (escuro) ou **Sistema**, que usa Papel ou Tinta conforme o seu sistema.
- **Contraste**: **Normal** ou **Alto**. O alto contraste usa texto, bordas e anéis de foco mais fortes.
- **Movimento**: **Completo**, **Reduzido** ou **Desligado**. Completo segue a opção de reduzir movimento do seu sistema. Com os outros dois nada se move: todas as imagens ficam paradas, e uma execução escreve suas requisições por segundo nas conexões.
- **Os sistemas abrem em**: **2D**, **Iso** ou **A última usada**.

**Canvas**

- **Alinhar à grade**: ligado ou desligado.
- **Rótulos das conexões**: **Sempre**, **Ao passar o mouse** ou **Nunca**.
- **Verificar enquanto você edita**: veja [Verificar enquanto você edita](#verificar-enquanto-você-edita). Ligado ou desligado.
- **Carga nos cartões**: as barras e a porcentagem de ocupação, ligado ou desligado.
- **Densidade de pacotes**: **Poucos**, **Normal** ou **Muitos** pacotes em movimento.

**Simulação**

- **Tráfego padrão**: o tráfego predefinido que o Sandbox usa quando abre.
- **Duração da execução**: **60 s**, **120 s** ou **300 s**. Vale só para as execuções do Sandbox; os testes dos problemas mantêm a própria duração.
- **Preços** (preços de tabela us-east-1) e **Mesma seed em toda execução** aparecem como informação.

**Idioma**: **Idioma do app**: English, Español ou Português (Brasil). Em inglês e em espanhol, todo o conteúdo está disponível. Em português do Brasil, estão traduzidos o app, os problemas com as dicas, soluções comentadas e reviravoltas, os dias de jogo, a história, os exemplos, os cartões de conceito, os guias de decisão e o glossário; o resto (as lições e a prática delas, entradas do Guia, padrões, quizzes, exercícios, replays de incidentes e trilhas de aprendizado) aparece em inglês por enquanto.

**Pacotes de problemas**: os pacotes instalados com **Desinstalar**, **Importar pacote…** e a caixa **Recomendar problemas de pacotes no Início**.

**IA**: desligada por padrão. O provedor (Anthropic ou compatível com OpenAI), o modelo, a chave de API no chaveiro do sistema, **Testar conexão**, os tempos limite, os tokens usados até agora, **Mostrar a prévia da solicitação de novo** e **Limpar histórico de IA**; veja [Revisão com IA](#revisão-com-ia-opcional).

**Dados**

- **Exportar progresso…** salva seu progresso em um só arquivo (`.kbarch.json`): resultados e envios de problemas, rascunhos, dicas, lições, perguntas e revisões, exercícios de estimativa, desafios de custo e suas configurações. Arquivos recentes e pacotes instalados ficam neste computador.
- **Importar progresso…** lê um arquivo desses e mostra o que ele contém e quantos dos seus registros você já tem, antes de mudar qualquer coisa. **Importar** combina: em cada registro vence o mais recente, e nada do que você fez se perde (um problema resolvido continua resolvido e a melhor pontuação só sobe). Um arquivo que não é um arquivo de progresso válido do KataBox Arch, ou que passa de 32 MB, é recusado e nada é importado.
- **Backups automáticos**: **Escolher pasta…** escolhe uma pasta; depois, quando o app abre ou fecha e um backup está na hora (**Backup a cada** 1 a 30 dias), ele grava lá o mesmo arquivo de Exportar, com o nome `katabox-arch-backup-AAAAMMDD-HHMMSS.kbarch.json` (UTC). **Backups a manter** define quantos ficam; os mais antigos são apagados, e só são apagados arquivos com exatamente esse nome. O primeiro backup também grava um README que explica isso. **Fazer backup agora** grava um na hora; **Desligar** para os backups (os arquivos ficam). Se um backup falhar, a seção diz por quê.

**Sobre**: a versão, o conteúdo (problemas, lições, exemplos e replays de incidentes), a pasta de dados, a licença e os **Avisos de terceiros**, os endereços da documentação e das alterações com botões **Copiar**, os atalhos de teclado, **Copiar diagnóstico…** (mostra exatamente o que copia: versões e contagens, sem designs nem caminhos) e a declaração de privacidade.

## Escrever os seus próprios problemas

Clique em **Escreva o seu** na página de Problemas (ou abra **Seus problemas** pela paleta de comandos), dê um nome ao problema e preencha:

- **Enunciado:** o nome, o que ensina, a dificuldade, o enunciado, três dicas e a solução comentada, em inglês e espanhol.
- **Números:** o pico de requisições por segundo, a meta de p95, a disponibilidade, o orçamento e o limite de erros.
- **Tráfego:** tipos de requisição com a sua proporção e rota: uma leitura (passando por um cache se o design tiver um), uma escrita, trabalho em fila, um download de arquivo ou uma chamada a um modelo.
- **Testes:** tráfego normal, um pico, um cartão que cai, um cartão que fica lento ou uma região perdida. Os testes ocultos são onde o design ingênuo deve falhar.
- **Designs:** o de referência (deve passar) e o ingênuo (a primeira tentativa óbvia, que deve falhar), tirados da tela ou de um arquivo salvo.

**Verificar** confere o problema como os incluídos são conferidos: a referência deve passar em todos os testes em 20 sementes, o design ingênuo deve falhar em um teste oculto em 20 sementes, e a busca da metade do custo é executada. Ele diz o que corrigir em frases simples. **Exportar** empacota os problemas que você marcar como um `.kbpack` que qualquer pessoa pode importar (abaixo).

## Sala de aula

A página **Sala de aula** tem duas abas. Tudo viaja como arquivos que você envia como quiser; não há servidor nem contas.

- **Professor(a):** escreva uma tarefa (um título, uma nota, uma data de entrega, problemas ou reviravoltas e exemplos para assistir antes) e clique em **Salvar arquivo da tarefa…**. Quando as entregas voltarem, **Importar entregas…** (várias de uma vez). O app julga de novo cada design entregue, então a tabela de resultados mostra o que cada design conquista; uma entrega cujas declarações não batem com os designs é marcada como **Declarações diferentes**.
- **Estudante:** **Importar tarefa…**, resolva os problemas como sempre, digite o seu nome e clique em **Salvar entrega…** para devolvê-la. Um problema de um pacote que você não tem avisa; instale o pacote antes.

## Pacotes de problemas

Um pacote de problemas é um conjunto de problemas extras que alguém compartilhou como arquivo `.kbpack`: a lista de um professor para a turma, a prática de entrevistas de uma equipe, uma coleção da comunidade. Um pacote contém só texto e designs, nunca código.

**Importar.** Pressione **Importar pacote…** na página Problemas ou nas Configurações e escolha o arquivo. O app verifica o pacote antes de instalar qualquer coisa ("Verificando o pacote…"); um pacote grande pode levar alguns segundos. As verificações:

- Cada arquivo está listado no pacote com um checksum SHA-256, e todos os checksums precisam bater. Arquivos desconhecidos, ausentes ou fora do lugar são recusados.
- Nomes, tamanhos e tipos de arquivo e o número de entradas são limitados, para que um pacote não consiga escrever fora da própria pasta nem encher o seu disco.
- Texto com scripts, frames incorporados ou marcação parecida é recusado. O texto de um pacote nunca carrega imagens nem segue links.
- Cada problema é carregado e validado como um embutido, e avaliado: o design de referência precisa passar em todos os testes, e o design ingênuo precisa falhar em um teste oculto.

Se o pacote passar, a prévia **Instalar este pacote?** mostra nome, autor, versão, licença, número de problemas e SHA-256, e o que vai acontecer (um pacote novo, uma atualização ou uma reinstalação). Ela também diz "Pacote não assinado, de <autor> (conforme informado no pacote). Instale apenas pacotes de pessoas em quem você confia.". Os pacotes não são assinados; o nome do autor é o que o pacote diz. Se quem compartilhou publicou o SHA-256, compare com o da prévia. Nada é instalado até você pressionar **Instalar**.

**Versões.** Um pacote só pode ser substituído por uma versão mais nova. Uma versão mais antiga, ou a mesma versão com conteúdo diferente, é recusada.

**Desinstalar.** Nas Configurações, **Desinstalar** tira os problemas do pacote do catálogo. Os seus envios continuam no seu histórico.

Os problemas de pacotes têm um selo e podem ser filtrados com **Origem**. O Início só os recomenda se você ligar **Recomendar problemas de pacotes no Início**.

## Privacidade

O KataBox Arch funciona offline. Ele nunca envia telemetria; Configurações › Sobre também diz isso. Os seus designs, progresso, conquistas e configurações ficam no seu computador.

- **Copiar link de compartilhamento** não faz nenhuma requisição de rede: o design vai dentro do link, depois do `#`, uma parte do endereço que os navegadores não enviam ao servidor. Qualquer pessoa a quem você der o link pode ver o design.
- **Relacionado no KataBox** abre o app KataBox no seu computador; ele não acessa a internet.
- Um link `katabox-arch://` só abre uma página do app; ele nunca edita, executa nem envia nada.

A revisão com IA fica desligada até você escolher um provedor em Configurações › IA. A partir daí o app só se conecta a esse provedor quando você aperta **Revisar meu design**, **Explicar**, **Enviar** no entrevistador IA ou **Testar conexão**; com um modelo no seu computador, nada sai dele. Ela nunca muda uma nota. [Revisão com IA](#revisão-com-ia-opcional) diz exatamente o que é enviado.

## Atalhos de teclado

| Atalho | Ação |
| --- | --- |
| Ctrl+K | Abrir ou fechar a paleta de comandos |
| Ctrl+N | Novo design |
| Ctrl+O | Abrir um design |
| Ctrl+S | Salvar |
| Ctrl+Shift+S | Salvar como |
| Ctrl+Z | Desfazer (Sandbox e problemas) |
| Ctrl+Y ou Ctrl+Shift+Z | Refazer (Sandbox e problemas) |
| Delete ou Backspace | Excluir a seleção no canvas |
| C | Começar a conectar a partir do cartão selecionado |
| Setas ou Tab, depois Enter | Escolher o destino de uma conexão e conectar |
| Esc | Cancelar uma conexão ou fechar um seletor |
| Alt (ao arrastar) | Posicionar um cartão livremente, sem alinhar à grade |
| Enter (em um item da Biblioteca) | Adicioná-lo ao canvas |
| Espaço (em uma lição) | Pausar ou continuar o desenho |
| 1, 2, 3 (em uma lição ou nas perguntas) | Escolher essa resposta |
| / (com o canvas vazio) | Buscar na Biblioteca |
| Setas esquerda e direita | Passo anterior e próximo em uma lição, um exemplo ou um cartão de conceito |

Um link **Pular para o conteúdo** aparece quando você pressiona Tab no topo de uma página. Configurações › Sobre também lista os atalhos.

## Solução de problemas

**"Este design foi salvo por uma versão mais nova do KataBox Arch."** O arquivo vem de uma versão posterior do app. Atualize o KataBox Arch para abri-lo. Arquivos mais antigos abrem normalmente; o app os atualiza ao ler.

**"Este não é um arquivo de design válido do KataBox Arch."** ou **"O arquivo é grande demais para abrir."** O arquivo está danificado, não é um design `.kbarch` ou passa do limite de 8 MB.

**"O design viola uma regra (conexões, ids ou valores), por isso não foi salvo."** Procure uma conexão que as regras não permitem ou uma propriedade fora do intervalo; o inspetor mostra o intervalo permitido quando você digita um valor.

**"Nenhuma requisição consegue passar por este design."** Conecte um Cliente a um serviço e verifique se cada tipo de requisição do enunciado chega aos componentes de que precisa.

**"Este design é grande demais para um link."** Compartilhe o arquivo `.kbarch` no lugar.

**"O KataBox não está instalado, então isto não pode ser aberto."** Relacionado no KataBox abre páginas no app KataBox. Instale o KataBox para abri-las; os títulos continuam dizendo o que procurar.

**Um pacote não foi instalado.** "Este pacote falhou nas verificações de segurança e de conteúdo" significa que uma das verificações falhou; a caixa de diálogo lista os motivos em **Por quê**. "Este pacote não pode substituir o instalado" significa que ele é mais antigo que o que você tem, ou é a mesma versão com conteúdo diferente. Peça ao autor um pacote corrigido ou mais novo.

**Um design recente diz "Arquivo não encontrado".** Ele foi movido ou excluído. Use **Esquecer** para removê-lo da lista e **Abrir…** para encontrá-lo de novo.

**Onde ficam os seus dados.** O seu progresso, as configurações, os arquivos recentes e os pacotes instalados ficam na pasta de dados do app. No Windows, é `%APPDATA%\dev.katabox.arch`. Os seus designs `.kbarch` ficam onde você os salvou. Builds de desenvolvimento do app mostram um selo **DADOS DE DEV** e guardam os dados em uma pasta separada terminada em `-dev`, para nunca tocarem no seu perfil real.
