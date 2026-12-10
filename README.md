# Elaborador de provas de Química

Site estático para elaborar provas de Química: banco de questões com LaTeX e notação química (mhchem), questões de múltipla escolha, V ou F, discursivas e numéricas parametrizadas, versões embaralhadas com semente reprodutível, cartão-resposta, gabarito e exportação para PDF (impressão do navegador), LaTeX (.tex) e JSON.

## Funcionalidades
- **Tipos de questão**: objetiva, mista (objetiva com quadro para cálculos, campo opcional `calc` = linhas), V ou F, numérica parametrizada e discursiva.
- **Minhas questões**: banco com busca e filtros (área, período, conteúdo, nível, tipo); editor em janela com barra de formatação, atalhos de notação química e pré-visualização.
- **Importação em lote**: várias provas em Word (.docx), PDF ou texto de uma vez. Reconhece numeração, alternativas (a), (A), padrão ENEM), gabarito ao final e itens V/F. Etapa de revisão antes de salvar, com alertas para erros típicos de extração (CI → Cl, H,0 → H2O, figura ausente, alternativa correta não definida).
- **Banco de questões**: questões-modelo de várias áreas da Química.
- **Montar prova**: cabeçalho, sorteio por nível, versões A–D com semente reprodutível, cartão-resposta, gabarito; exporta PDF (impressão), LaTeX e JSON.
- **Minhas provas**: salvar, reabrir e duplicar provas.
- **Folha de respostas com QR code**: cada versão sai com uma folha de leitura (QR + quatro marcadores de canto + bolhas).
- **Corrigir**: lê a folha pela câmera do celular ou por foto, identifica prova e versão pelo QR e corrige as objetivas com o gabarito certo; resultados exportáveis em CSV.

## Uso
Abra `index.html` no navegador ou publique pelo GitHub Pages (Settings → Pages → Deploy from branch → `main` / root). Os dados ficam no `localStorage` do navegador; use o backup .json para transferir entre dispositivos.

## Notação
- Matemática: `$...$` e `$$...$$` (KaTeX)
- Química: `$\ce{N2O4 <=> 2 NO2}$`, unidades: `$\pu{kJ mol-1}$` (mhchem)
- Variáveis em questões numéricas: `[[m]]` no enunciado; `m = 2.0 .. 20.0 passo 0.5`; fórmula `m/16.04*44.01`

## Login com Google e banco no Google Drive

Com `CLIENT_ID` preenchido em `index.html`, o site abre numa tela de entrada e só mostra o editor depois do login com Google. Os dados (`st`) ficam no arquivo `elaborador-provas.json` do Drive da conta que entrou (escopo `drive.file`: o site vê apenas os arquivos que ele mesmo criou). O `localStorage` funciona como cache; cada alteração é enviada ao Drive cerca de 1,5 s depois.

- Ao entrar num navegador que ainda não foi vinculado ao arquivo do Drive, a cópia do Drive prevalece; a cópia local anterior fica em `elaborador-provas.v1.bak`.
- Num navegador já vinculado, prevalece a cópia mais recente (`st.upd`).
- "Sair" revoga o token e apaga a cópia local deste navegador.
- Quem pode entrar é controlado no Google Cloud: tela de consentimento "Em teste", com a lista de usuários de teste.

Com `CLIENT_ID` vazio, o site funciona em modo local, sem login.
