# Corretor de Provas (app Android)

App de correção dos cartões-resposta gerados pelo Elaborador de provas. Funciona offline; os dados ficam só no aparelho.

- **Corrigir**: câmera contínua, foto tirada na hora, foto da galeria ou marcação à mão. Com QR, reconhece prova e versão; sem QR legível, usa a prova e a versão escolhidas. Antes de salvar, mostra a imagem com os destaques e permite corrigir qualquer leitura com um toque.
- **Gabarito**: troca a resposta, os pontos e anula itens; as notas já salvas são recalculadas. Provas criadas no app também aceitam incluir questões, versões e mudar o número de alternativas.
- **Notas**: por prova e por turma, com média, mediana, acerto por item e exportação .csv (Excel/Planilhas, separador `;`).
- **Cartão**: gera o cartão (mesmo formato v2 do site, com QR) em PNG para imprimir.
- **Dados**: importa os gabaritos do `.json` do banco do site (campo `keys`) e faz cópia de segurança do app.

O leitor (`omr.js`) reproduz `omrLayout`/`omrLayoutV1`, `rowsHash` e o QR `EP1|pid|versão|hash` do `index.html`. Se o cartão do site mudar, atualize os dois juntos.

## APK
`apk/` empacota esta pasta com Capacitor; o workflow `.github/workflows/apk.yml` compila e publica `corretor-provas.apk` na Release `corretor-apk`. Com os secrets `ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_PASS` o APK sai assinado sempre com a mesma chave (atualiza sem desinstalar); sem eles, sai com chave de depuração temporária.

Também roda como página: `https://thiagosampaiocastro.github.io/Provas-Quimica/corretor/` (Chrome → “Adicionar à tela inicial”).
