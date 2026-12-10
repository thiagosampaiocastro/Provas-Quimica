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

## Banco em arquivo (Google Drive para computador)

No Chrome ou Edge do computador, o banco (questões, provas, gabaritos das versões e resultados) pode ser gravado num arquivo `.json` escolhido pelo usuário, de preferência dentro da pasta do Google Drive para computador; o próprio Drive sincroniza o arquivo entre máquinas. Usa a File System Access API; nenhum login nem chave no código.

- "Criar banco novo" grava o conteúdo atual do navegador num arquivo novo; "Abrir banco" carrega um arquivo existente (o arquivo prevalece; a cópia local anterior fica em `elaborador-provas.v1.bak`).
- Cada alteração é gravada no arquivo cerca de 1 s depois. O navegador lembra o arquivo (IndexedDB) e, ao reabrir o site, pede permissão com um clique.
- Antes de gravar, e ao voltar à aba, o site verifica se o arquivo mudou em disco (outro computador sincronizado pelo Drive). Sem alterações locais pendentes, adota a versão do arquivo; com alterações dos dois lados, pergunta qual manter.
- O `localStorage` continua como cache. Em navegadores sem a API (Firefox, Safari, celular), o site oferece "Baixar banco (.json)" e o retorno por Importar.
