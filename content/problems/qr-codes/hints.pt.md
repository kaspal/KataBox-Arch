## 1

A imagem de um código nunca muda depois de criada, e a mesma imagem é carregada milhares de vezes. Quantas vezes ela realmente precisa ser desenhada?

## 2

Cada visualização que chega a um App Server custa uma renderização e uma leitura no object storage. Coloque na frente algo que guarde a imagem pronta, perto de quem vê, enquanto a imagem continuar a mesma: assim, uma multidão repentina olhando para um código não custa nada. Mantenha uma pequena camada de App Servers atrás para os códigos que ninguém pediu recentemente.

## 3

Ligue os clientes a uma CDN CloudFront com um TTL de 604.800 s (7 dias, o máximo que ela permite), depois um AWS ALB, 2 App Servers Go com um tempo de serviço de 30 ms, e S3. Ligue os clientes apenas à CDN, para que toda visualização passe por ela.
