## 1

Quanto custa a um banco de dados relacional guardar um valor de 1 MB, e o que ele não consegue fazer enquanto está ocupado com um?

## 2

Guarde os corpos dos pastes no armazenamento de objetos, que leva mais ou menos o mesmo tempo qualquer que seja o tamanho, e guarde em cache as leituras populares para que elas pulem o armazenamento por completo.

## 3

Ligue os App Servers ao Object Storage (S3) para os corpos dos pastes e a um Cache Redis de alguns GB para os pastes quentes; você não precisa de nenhum SQL Database. Cada criação mantém uma thread do App Server ocupada enquanto faz o upload, então rode cerca de 4 App Servers Go para deixar espaço para uma rajada.
