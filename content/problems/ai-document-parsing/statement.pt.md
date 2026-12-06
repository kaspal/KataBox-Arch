# Análise de documentos (PDFs e digitalizações)

## O produto

Você opera a entrada de documentos de uma seguradora. Os clientes abrem um sinistro enviando a documentação: notas fiscais, recibos, laudos médicos, em PDF ou digitalizados pelo celular. Para cada documento, um serviço de OCR transforma as páginas em texto, e um modelo de linguagem lê o texto e extrai os campos de que o sinistro precisa (datas, valores, prestador, número da apólice). Os campos são salvos no banco de dados de sinistros, e o cliente os vê na página do sinistro alguns segundos depois.

Alguns arquivos não podem ser lidos de jeito nenhum: um envio truncado, um PDF protegido por senha, uma digitalização que é só uma página preta. Abrir um deles falha sempre, não importa quantas vezes você tente. Na maioria dos dias quase não há nenhum. Às vezes o scanner de um parceiro quebra e envia arquivos danificados por horas. Um arquivo danificado não pode sumir: alguém da equipe de sinistros precisa vê-lo e pedir ao cliente uma nova cópia.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Envios no pico | 6 documentos/s |
| p95 do envio até os campos salvos | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Documentos perdidos | nenhum |
| Documentos legíveis em uma Dead-Letter Queue | nenhum |
| Orçamento | US$ 100.000 por mês |

## O tráfego

- **Enviar um documento** (95%). O app do cliente envia o arquivo a um App Server, que o guarda em Object Storage e publica o documento em uma Queue, e então responde. Um Worker pega o documento da Queue, lê o arquivo, chama o serviço de OCR, envia o texto a um cartão Model Inference e salva os campos em um banco de dados SQL.
- **Enviar um documento danificado** (5%). O mesmo caminho, mas o Worker falha no arquivo toda vez que o abre, antes de qualquer chamada de OCR ou ao modelo. Em um dia normal não há nenhum.

O texto de um documento tem cerca de 1.500 tokens (4.000 no p95), e os campos extraídos cerca de 150 tokens (300 no p95). O serviço de OCR é um provedor externo (`ocr`): cerca de 1,5 s por documento na mediana, 5 s no p99. A conta do modelo permite 4.000 requisições e 2.000.000 de tokens por minuto (o "Limite de requisições por minuto" e o "Limite de tokens por minuto" do cartão): o simulador os aplica a todo cartão Claude API (o Inspector os mostra, somente leitura). Um Worker mantém seu slot durante a chamada de OCR e a chamada ao modelo.

O tempo medido vai do envio até os campos serem salvos. Quando um Worker falha em um documento, a Queue tenta de novo depois de 1 s, depois 2 s, 4 s e assim por diante, dobrando até 32 s entre tentativas, até o seu "Máximo de novas tentativas". Um documento que falha em todas as novas tentativas vai para uma Dead-Letter Queue se houver uma conectada à Queue; caso contrário, ele se perde. Um documento danificado deve ir para a Dead-Letter Queue. Um documento legível ali é um sinistro que ninguém processou, então o avaliador o conta. Até ser salvo ou ir para a Dead-Letter Queue, um documento não está concluído, e conta como atrasado.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: 6 documentos legíveis por segundo durante dois minutos.

Há mais dois testes ocultos, dos quais você vê só o nome: **O scanner de um parceiro envia arquivos danificados** e **O serviço de OCR fica fora do ar por 30 s**. Seu design precisa passar nos três.
