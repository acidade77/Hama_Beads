# Bead Pixel Studio

Aplicativo web para converter imagens (JPG, JPEG, PNG, WEBP) em **moldes de Pixel Art para miçangas** (Hama / Perler Beads), com contagem exata de materiais, exportação PNG/PDF e um **modo de montagem guiada** para usar no celular ou tablet ao lado da placa.

Tudo roda localmente no navegador: sem cadastro, sem servidor e sem enviar imagens para fora do dispositivo.

## Funcionalidades

- **Upload**: selecionar ou arrastar imagem, validação de formato/tamanho, substituir, remover, girar, recortar e enquadrar (por toque ou mouse).
- **Conversão real** (Web Worker, sem travar a interface): grades de 16×16 a 100×100 ou personalizadas (até 200×200), proporção mantida, redimensionamento por média de área (fotos) ou cor dominante (desenhos), brilho/contraste/saturação, limite de cores, quantização por corte mediano ou por paleta (eliminação gulosa em espaço Lab), dithering Floyd–Steinberg opcional e transparência → posição vazia.
- **Paletas**: paleta universal (48 cores) e básica (16), paleta automática extraída da imagem, paletas personalizadas (criar, copiar, adicionar/remover cores, nome + HEX). Arquitetura pronta para catálogos oficiais (`src/core/catalog.ts`) — nenhum código comercial foi inventado.
- **Grade de montagem**: zoom (roda/pinça), movimentação, contorno por miçanga, linhas a cada 10, coordenadas, números de identificação, mostrar/ocultar grade, coordenadas, cores e números; toque para identificar a cor.
- **Edição**: pintar miçangas individualmente, conta-gotas, substituir/remover/adicionar cores, **desfazer/refazer** (Ctrl+Z / Ctrl+Y) e comparação deslizante original × convertida.
- **Materiais**: nome, HEX, identificação, quantidade, porcentagem e total geral; dimensões físicas (2,6 mm, 5 mm ou personalizado). Exporta CSV e PDF.
- **Exportação**: PNG da Pixel Art, PNG com grade/coordenadas/números, PDF do molde (capa com referência e dimensões, legenda, grade numerada dividida em páginas A4 com mapa das partes), PDF só com legenda, **tamanho real** e impressão direta.
- **Projetos** salvos automaticamente no IndexedDB, com tela inicial, recentes e galeria.

### Modo de montagem guiada (celular e tablet)

- Painel de cores por toque, com nome, código, total, montadas e restantes; botões grandes para avançar/voltar entre as cores.
- Destaque da cor selecionada em três visualizações: **demais em cinza**, **demais em branco** ou **só contorno discreto**. Posições que faltam recebem contorno e ponto de destaque.
- Toque na posição para marcar como montada (✓) e toque de novo ou **Desfazer** para desmarcar. Só é possível marcar a cor selecionada; tocar em outra cor mostra um aviso com atalho para trocar de cor.
- Painel de progresso em tempo real (ex.: *Total 120 · Montadas 45 · Restantes 75 · 37,5%*) e progresso geral do projeto.
- Zoom por pinça, movimentação com os dedos, layout próprio para retrato e paisagem, opção de manter a tela ligada (Wake Lock) e “Visão completa” para ver o desenho inteiro a qualquer momento.
- Salva automaticamente cor selecionada, marcações, progresso, modo de visualização e a última posição/zoom da grade: ao voltar, continua exatamente de onde parou.
- **Placa sobre a tela**: a grade aparece em tamanho real (2,6 mm, 5 mm ou tamanho personalizado) para apoiar a placa transparente diretamente sobre o celular ou tablet. Inclui calibração da tela com a própria placa (alinhando os pinos sobre círculos desenhados), cartão ou régua (salva no aparelho), navegação por trechos (ou miçanga a miçanga), ajuste fino de alinhamento, miçangas redondas, botão para marcar o trecho da cor como montado, tela cheia, tela sempre ligada e **trava contra toques**: com a placa apoiada, a tela ignora toques e só destrava segurando o cadeado por 1 segundo.
- **Não altera** a imagem original nem a Pixel Art — apenas a visualização. As marcações ficam separadas e são validadas contra a grade.

## Como executar

Requisitos: Node.js 20+ e npm.

```bash
npm install
npm run dev        # servidor de desenvolvimento em http://localhost:5173
npm test           # testes unitários (conversão, contagem, modo guiado, edição)
npm run build      # build de produção em dist/
npm run preview    # serve o build localmente
```

Para usar no celular/tablet na mesma rede: `npm run dev -- --host` e abra o endereço exibido.

## Publicação

O app é publicado automaticamente no **GitHub Pages** a cada push na `main` (`.github/workflows/deploy.yml`: testes → build → deploy), em `https://<usuário>.github.io/<repositório>/`.

Para ativar uma única vez: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

O build (`dist/`) é estático e usa roteamento por hash, então também pode ir para qualquer outra hospedagem estática (Netlify, Vercel, Cloudflare Pages…). Para servir em um subcaminho, defina `BASE_PATH` no build (ex.: `BASE_PATH=/Hama_Beads/ npm run build`).

## Estrutura

```
src/
  core/        tipos, paletas, criação de projeto, ponto de extensão de catálogos
  lib/         algoritmos puros: redimensionamento, quantização, conversão, materiais,
               lógica do modo guiado, edição da grade, exportação PNG/PDF
  workers/     Web Worker de conversão
  services/    IndexedDB, repositórios (interface pronta para nuvem), conta/planos (stub)
  hooks/       projeto com auto-salvamento e histórico, rotas, paletas, wake lock
  components/  grade em canvas (zoom/pinça/toque), recorte, painel de cores, paletas
  pages/       Início, Editor, Materiais, Exportação, Montagem guiada
```

## Preparado para o futuro

`ProjectRepository`/`PaletteRepository` isolam o armazenamento (trocar por uma implementação em nuvem não exige mudar as telas), `CatalogProvider` recebe catálogos oficiais de fabricantes, `services/account.ts` reserva o lugar de usuários e planos, e os projetos já têm `ownerId`/`remoteId`.

## Tecnologias

React 19, TypeScript, Vite, Tailwind CSS 4, Lucide Icons, Canvas API, Web Workers, jsPDF e IndexedDB.
