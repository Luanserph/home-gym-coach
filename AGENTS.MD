# AGENTS.md — Home Gym Coach (Web + Android APK)

## Visão do Produto
Aplicativo mobile-first, 100% offline-first, de acompanhamento de hipertrofia em casa com motor de **Coach Inteligente** em tempo real e **Montador Exato de Anilhas**. Deve rodar perfeitamente na Web (Vercel/PWA) e como aplicativo Android nativo via Capacitor.

## Stack Obrigatória
- **Frontend:** React 19 + TypeScript (strict) + Vite + Tailwind CSS + Lucide React
- **Gráficos:** Recharts (responsivo, tema escuro)
- **Persistência Offline:** Dexie.js (IndexedDB) com exportação/importação completa em JSON
- **Testes:** Vitest (obrigatório cobrir `plateSolver.ts` e `coachEngine.ts`)
- **Mobile Nativo:** Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/local-notifications`, `@capacitor/haptics`, `@capacitor-community/keep-awake`)

## Regras de Interface e UX (Não Negociáveis)
1. **Topo 100% rolável:** NUNCA usar `position: sticky` ou `fixed` no cabeçalho, abas ou seletores de prontidão/fase. Respeitar `env(safe-area-inset-top)` para telas Android com notch/câmera.
2. **Barra inferior compacta fixa:** Apenas a barra de cronômetro (`BottomTimerBar`) fica fixa no rodapé, exibindo descanso (`-15s`, `+15s`, `Iniciar/Pausar`, `Pular`) e mini contador de sessão (`00:00 / 60m`) com alertas visuais aos 50 e 60 minutos.
3. **Tema:** Dark mode de alto contraste (`#0B1120` fundo, `#111827` cards, esmeralda `#10B981` para sucesso/ação, âmbar `#F59E0B` para alerta, vermelho `#EF4444` para fadiga/limite).
4. **Idioma:** Toda a interface, textos do Coach e guias em Português (Brasil).

## Regras de Domínio — Inventário Real e Solver de Anilhas (`src/engine/plateSolver.ts`)
- **Inventário padrão editável (26 anilhas = 76 kg):**
  - `10kg`: 2 | `5kg`: 2 | `4kg`: 2 | `3kg`: 2 | `2.5kg`: 4 | `2kg`: 4 | `1.5kg`: 8 | `1kg`: 2
- **Pesos padrão de barras editáveis (com toggle "incluir peso da barra"):**
  - Barra Reta: `8 kg` | Barra W: `6 kg` | Halter (cada): `2 kg`
- **5 modos de equipamento suportados:**
  1. `barbell_straight`: anilhas divididas igualmente entre os 2 lados (usa pares disponíveis).
  2. `barbell_ez`: anilhas divididas igualmente entre os 2 lados.
  3. `dumbbell_single`: 1 halter (2 pontas iguais).
  4. `dumbbell_pair`: 2 halteres simultâneos. Priorizar 2 halteres idênticos (4 pontas iguais); se não houver 4 unidades da mesma anilha, resolver 2 halteres **equivalentes** com o mesmo peso exato por lado (ex.: H1 `10kg/lado` e H2 `5+3+2kg/lado`) sem reutilizar a mesma anilha física.
  5. `bodyweight_extra`: qualquer subconjunto das 26 anilhas (ex.: mochila/cinto na barra fixa ou anilha no peito).
- **Saída do solver:** retornar se o peso é exato, a lista de anilhas por ponta/halter, o número mínimo de peças e os dois pesos reais mais próximos (`nearestLower`, `nearestUpper`) caso o alvo não seja montável.

## Regras de Domínio — Coach Inteligente (`src/engine/coachEngine.ts`)
- **Fases:**
  - `adaptation` (Semanas 1–2): alvo RIR 2–3, bloqueia saltos agressivos de carga, alerta se RIR ≤ 1 e adiciona +30s no descanso.
  - `progression` (Semana 3+): alvo RIR 1–2, aplica Dupla Progressão.
- **Prontidão Diária:** `peak` (🔥 100%), `normal` (⚡ Normal), `tired` (🔋 Cansado — adiciona +30s automáticos no descanso e reduz exigência de salto de carga).
- **Auto-regulação intra-série (ao concluir cada série):**
  - Analisar `weight`, `reps`, `rir`, `repMin`, `repMax`, `phase`, `readiness`.
  - Sempre arredondar/encaixar qualquer carga sugerida para um peso **realmente montável** via `plateSolver`.
  - Preencher automaticamente a carga da próxima série ainda não concluída marcando `coachAdjusted: true` e exibir selo de resultado (`🔥 Teto Batido`, `✅ Na Meta`, `⬆️ Leve`, `⚠️ Fadiga`) + instrução curta e objetiva.
- **Entre sessões & Estagnação:**
  - Quando todas as séries atingirem `repMax` com `RIR >= 1` na fase de progressão, desbloquear a próxima carga montável para a sessão seguinte.
  - Se o usuário mantiver carga e repetições estagnadas (ou em queda) por 3 sessões seguidas no mesmo exercício, emitir alerta de **Platô / Deload Sugerido** (-10% de carga por 1 semana ou ajuste de faixa de reps).

## Ficha Padrão (Upper / Lower + Upper C, 50–60 min)
- **Upper A:** Barra fixa pronada (3x 6–10), Floor Press com halteres (3x 6–10), Remada curvada barra reta (3x 8–10), Elevação lateral halteres (4x 10–15), Bi-set Tríceps testa barra W + Rosca direta barra W (3x 10–12).
- **Lower A:** Agachamento Búlgaro halteres (3x 8–10), Agachamento Frontal/Zercher barra reta (3x 8–12), Stiff halteres (3x 10–12), Panturrilha unilateral degrau (4x 12–15), Elevação de pernas na barra fixa (3x 10–15).
- **Upper B:** Barra fixa supinada / Chin-up (3x 6–10), Flexão pés elevados + carga (3x 8–12), Remada serrote unilateral halter (3x 8–10), Desenvolvimento em pé barra/halteres (3x 8–12), Encolhimento pesado barra reta (4x 8–12).
- **Lower B:** Stiff / RDL barra reta (3x 6–10), Afundo / Passada halteres (3x 8–10), Elevação pélvica / Hip Thrust barra reta (3x 10–12), Panturrilha unilateral degrau (4x 12–15), Abdominal supra com anilha (3x 12–15).
- **Upper C (Opcional):** Remada aberta curvada barra reta (3x 10–12), Encolhimento halteres (4x 10–12), Bi-set Elevação lateral + Crucifixo inverso inclinado halteres (3x 12–15), Bi-set Rosca martelo halteres + Tríceps francês barra W (3x 10–12), Barra fixa finalização (2x até 1–2 RIR).

## Execução Visual (`ExerciseDemoModal.tsx`)
Cada exercício deve abrir um modal de demonstração contendo:
1. **Diagrama SVG animado em CSS/SMIL** em loop contínuo mostrando postura inicial/final, trajetória da carga e tempo de contração (funciona 100% offline).
2. **Mapa muscular SVG (frente e costas)** destacando em esmeralda os músculos primários e em âmbar os secundários.
3. **Checklist de 3 pontos técnicos** (Setup, Execução, Erro Comum) + botão opcional para abrir busca rápida em vídeo externo.

## Padrões de Qualidade
- Nenhum código incompleto, placeholder ou `// TODO`.
- Sempre rodar `npm run test` e `npm run build` ao final de cada fase para validar zero erros de TypeScript ou build.