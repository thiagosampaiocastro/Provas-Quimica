# Elaborador de provas de Química

Site estático para elaborar provas de Química: banco de questões com LaTeX e notação química (mhchem), questões de múltipla escolha, V ou F, discursivas e numéricas parametrizadas, versões embaralhadas com semente reprodutível, cartão-resposta, gabarito e exportação para PDF (impressão do navegador), LaTeX (.tex) e JSON.

## Uso
Abra `index.html` no navegador ou publique pelo GitHub Pages (Settings → Pages → Deploy from branch → `main` / root). Os dados ficam no `localStorage` do navegador; use o backup .json para transferir entre dispositivos.

## Notação
- Matemática: `$...$` e `$$...$$` (KaTeX)
- Química: `$\ce{N2O4 <=> 2 NO2}$`, unidades: `$\pu{kJ mol-1}$` (mhchem)
- Variáveis em questões numéricas: `[[m]]` no enunciado; `m = 2.0 .. 20.0 passo 0.5`; fórmula `m/16.04*44.01`
