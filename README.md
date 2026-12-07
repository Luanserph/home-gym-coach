<div align="center">
  <img src="public/icon.svg" alt="Home Gym Coach Logo" width="96" height="96" />

  <h1>Home Gym Coach</h1>

  <p>
    <strong>Aplicativo offline-first de hipertrofia em casa com Coach Inteligente em tempo real, Montador Exato de Anilhas e Execução Visual SVG.</strong>
  </p>

  <p>
    <a href="https://github.com/Luanserph/home-gym-coach/actions/workflows/android-apk.yml">
      <img src="https://github.com/Luanserph/home-gym-coach/actions/workflows/android-apk.yml/badge.svg" alt="Build Android APK" />
    </a>
    <a href="https://github.com/Luanserph/home-gym-coach/releases">
      <img src="https://img.shields.io/github/v/release/Luanserph/home-gym-coach?include_prereleases&color=10B981&label=Release" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-PWA-646CFF?logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-Dark_UI-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Capacitor-Android-119EFF?logo=capacitor&logoColor=white" alt="Capacitor Android" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-10B981.svg" alt="MIT License" />
    </a>
  </p>

  <p>
    <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLuanserph%2Fhome-gym-coach">
      <img src="https://vercel.com/button" alt="Deploy with Vercel" />
    </a>
  </p>

  <p>
    <a href="#-acesso-web-pwa-e-android-apk">Download APK & Web</a> •
    <a href="#-funcionalidades-principais">Funcionalidades</a> •
    <a href="#-arquitetura-técnica">Arquitetura</a> •
    <a href="#-desenvolvimento-local">Desenvolvimento</a> •
    <a href="#-roadmap">Roadmap</a>
  </p>
</div>

---

## 🎯 Visão Geral

O **Home Gym Coach** foi projetado para quem treina pesado em casa com pesos livres (**barra fixa, barra reta, barra W, halteres e inventário real de anilhas**) e precisa da precisão de um aplicativo nativo sem depender de internet ou assinaturas.

A mesma base de código alimenta simultaneamente a **versão Web/PWA** (hospedada na Vercel) e o **aplicativo Android nativo (`.apk`)** via Capacitor, garantindo notificações exatas de descanso mesmo com a tela bloqueada e armazenamento 100% offline em IndexedDB.

---

## ✨ Funcionalidades Principais

- **🧠 Coach Inteligente em Tempo Real (`coachEngine`)**
  - **Auto-regulação intra-série:** analisa Carga, Repetições, RIR (`0`, `1`, `2`, `3+`), Fase (`Adaptação` vs. `Progressão`) e Prontidão Diária (`🔥 100%`, `⚡ Normal`, `🔋 Cansado`), ajustando automaticamente a carga da próxima série e o tempo de descanso.
  - **Dupla Progressão Real:** só desbloqueia aumentos de carga para combinações fisicamente montáveis com as suas anilhas.
  - **Detecção de Platô:** identifica estagnação após 3 sessões consecutivas no mesmo exercício e sugere *deload* ou ajuste de faixa de repetições.
- **🏋️ Montador Exato de Anilhas (`plateSolver`)**
  - Pré-configurado para inventário real (padrão de **76 kg em 26 anilhas**: `2×10`, `2×5`, `2×4`, `2×3`, `4×2.5`, `4×2`, `8×1.5`, `2×1 kg`) e totalmente editável.
  - Suporte completo a **5 modos de equipamento**: Barra Reta, Barra W, Halter Unilateral, **Par de Halteres** (montando pares idênticos ou equivalentes sem reutilizar a mesma anilha física) e Peso Corporal + Extra.
  - Sugestão instantânea de 1 toque para os pesos reais mais próximos (`nearestLower` / `nearestUpper`) quando uma carga impossível é digitada.
- **🎬 Execução Visual 100% Offline**
  - Modal de demonstração com **animação SVG em loop**, **mapa muscular anatômico** (primários em esmeralda, secundários em âmbar) e checklist de 3 pontos técnicos (*Setup*, *Execução* e *Erro Comum*).
- **⏱️ Cronômetro Nativo + Controle de Sessão (60 min)**
  - Barra inferior fixa compacta com topo 100% rolável.
  - No Android, utiliza `LocalNotifications`, `Haptics` e `KeepAwake` para disparar alertas de descanso mesmo em segundo plano; na Web, faz fallback transparente para Web Audio API e vibração do navegador.
- **📊 Analytics & Backup Portátil**
  - Gráficos interativos (Recharts) de evolução de carga por exercício, tonelagem por sessão e volume semanal por grupo muscular.
  - Persistência offline em **IndexedDB (Dexie.js)** com exportação e importação completa em `.json`.

---

## 📸 Preview do Aplicativo

> Salve as capturas reais do aplicativo em `docs/screenshots/` com os nomes abaixo para exibir a galeria automaticamente no GitHub.

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="docs/screenshots/treino.png" alt="Tela de Treino e Coach" width="210" /><br />
        <sub><strong>Treino & Auto-regulação</strong></sub>
      </td>
      <td align="center">
        <img src="docs/screenshots/montador.png" alt="Montador de Anilhas" width="210" /><br />
        <sub><strong>Montador Exato de Anilhas</strong></sub>
      </td>
      <td align="center">
        <img src="docs/screenshots/execucao.png" alt="Execução SVG e Mapa Muscular" width="210" /><br />
        <sub><strong>Execução SVG & Anatomia</strong></sub>
      </td>
      <td align="center">
        <img src="docs/screenshots/graficos.png" alt="Gráficos de Evolução" width="210" /><br />
        <sub><strong>Progresso & Tonelagem</strong></sub>
      </td>
    </tr>
  </table>
</div>

---

## 📱 Acesso Web (PWA) e Android (APK)

### 🌐 Versão Web / PWA (Vercel)
Você pode manter o app rodando online com deploy contínuo gratuito na **Vercel** — a cada `git push` na branch `main`, a versão Web é atualizada automaticamente:

1. Clique no botão **Deploy with Vercel** no topo deste README (ou importe `Luanserph/home-gym-coach` no painel da Vercel).
2. O preset **Vite** é detectado automaticamente (`Build Command: npm run build` | `Output Directory: dist`).
3. No celular, abra a URL gerada e selecione **"Adicionar à tela inicial"** para usar como PWA offline.

### 🤖 Aplicativo Android Nativo (`.apk`)
O workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) roda os testes unitários, compila o front-end e gera o `.apk` automaticamente na nuvem:

- **Via Releases (recomendado):** baixe o `app-debug.apk` diretamente na página de [Releases](https://github.com/Luanserph/home-gym-coach/releases).
- **Via Actions (último commit):** acesse a aba [Actions](https://github.com/Luanserph/home-gym-coach/actions), abra a execução mais recente do **Build Android APK** e baixe o artifact `home-gym-coach-apk`.

---

## 🧱 Arquitetura Técnica

```text
home-gym-coach/
├── .github/workflows/
│   └── android-apk.yml           # CI/CD: Vitest + Build Vite + Capacitor Sync + Gradle APK
├── android/                      # Projeto nativo Android gerado pelo Capacitor
├── public/
│   ├── icon.svg                  # Identidade visual / ícone PWA
│   └── manifest.json             # Manifesto PWA
├── src/
│   ├── engine/                   # Núcleo puro de regras de negócio (100% testável)
│   │   ├── plateSolver.ts        # Solver combinatório exato para os 5 modos de equipamento
│   │   ├── plateSolver.test.ts   # Testes unitários do solver (incluindo pares equivalentes)
│   │   ├── coachEngine.ts        # Motor de auto-regulação, dupla progressão e platô
│   │   └── coachEngine.test.ts   # Testes unitários do Coach
│   ├── data/
│   │   ├── defaultInventory.ts   # Inventário padrão (76 kg em 26 anilhas + barras)
│   │   ├── workouts.ts           # Divisão Upper / Lower + Upper C (50–60 min)
│   │   └── exerciseGuides.ts     # Metadados anatômicos, dicas técnicas e animações SVG
│   ├── storage/
│   │   └── db.ts                 # Camada IndexedDB (Dexie.js) + backup/restore JSON
│   ├── services/
│   │   └── nativeTimer.ts        # Bridge Capacitor (Notifications, Haptics, KeepAwake) + fallback Web
│   ├── components/
│   │   ├── WorkoutView.tsx       # Tela principal de sessão e histórico rápido
│   │   ├── ExerciseCard.tsx      # Card de exercício com RIR, montagem em tempo real e selos
│   │   ├── ExerciseDemoModal.tsx # Animação SVG offline + mapa muscular frente/costas
│   │   ├── PlateAssemblerModal.tsx # Diagrama proporcional de barras/halteres + editor de anilhas
│   │   ├── CoachGuideModal.tsx   # Guia visual de RIR, selos e dupla progressão
│   │   ├── ProgressChartsModal.tsx # Dashboards Recharts + exportação JSON
│   │   └── BottomTimerBar.tsx    # Barra fixa inferior de descanso e relógio de sessão
│   ├── types/index.ts            # Tipagem estrita TypeScript
│   └── utils/                    # Formatadores e síntese de áudio (Web Audio API)
├── capacitor.config.ts           # Configuração do App ID e plugins nativos
├── AGENTS.MD                     # Especificação de arquitetura e regras de domínio
└── vite.config.ts
```

---

## 🛠️ Stack de Tecnologias

| Camada | Tecnologia | Papel no Projeto |
| :--- | :--- | :--- |
| **Interface** | React 19 + TypeScript + Tailwind CSS | UI mobile-first, dark mode de alto contraste e tipagem estrita |
| **Ícones & Gráficos** | Lucide React + Recharts | Iconografia vetorial e dashboards de carga/tonelagem/volume |
| **Build & Qualidade** | Vite + Vitest | Empacotamento rápido e testes automatizados dos motores de lógica |
| **Armazenamento** | Dexie.js (IndexedDB) | Persistência local offline-first com exportação/importação JSON |
| **Mobile Nativo** | Capacitor + Gradle | Empacotamento `.apk`, notificações exatas, haptics e *keep-awake* |
| **CI/CD & Hosting** | GitHub Actions + Vercel | Build automático do APK e deploy contínuo da versão Web/PWA |

---

## 💻 Desenvolvimento Local

### Pré-requisitos
- **Node.js 24+** e **npm**
- *(Opcional, apenas para compilar APK localmente)* **JDK 21** e **Android SDK**

### Comandos
```bash
# 1. Clonar o repositório
git clone [https://github.com/Luanserph/home-gym-coach.git](https://github.com/Luanserph/home-gym-coach.git)
cd home-gym-coach

# 2. Instalar dependências
npm install

# 3. Rodar ambiente Web em modo desenvolvimento
npm run dev

# 4. Executar suíte de testes unitários (Coach + Solver)
npm run test -- --run

# 5. Compilar build de produção Web
npm run build

# 6. Sincronizar alterações com o projeto Android (Capacitor)
npx cap sync android
```

---

## 🧩 Como Expandir o Projeto

- **Adicionar novos exercícios ou fichas:** edite `src/data/workouts.ts` e registre a referência técnica/anatômica correspondente em `src/data/exerciseGuides.ts`.
- **Alterar o inventário padrão de anilhas/barras:** ajuste `src/data/defaultInventory.ts` (ou edite diretamente dentro do app pelo modal **Minhas Anilhas**).
- **Publicar uma nova Release com APK automático:**
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```

---

## 🗺️ Roadmap

- [x] Motor de auto-regulação intra-série e dupla progressão (`coachEngine`)
- [x] Solver exato para inventário real com suporte a par de halteres equivalentes (`plateSolver`)
- [x] Execução visual 100% offline com animação SVG e mapa muscular anatômico
- [x] Empacotamento Android nativo via Capacitor com notificações de descanso em segundo plano
- [x] Pipeline CI/CD no GitHub Actions para geração automática de `.apk`
- [ ] Geração de APK assinado (*Release Build*) via GitHub Secrets
- [ ] Sincronização opcional de backup na nuvem (Google Drive / exportação automática)
- [ ] Modo *Deload Automático* de 1 semana com ajuste global de volume e cargas
- [ ] Suporte a criador de fichas customizadas direto pela interface

---

## 📄 Licença

Este projeto está sob a licença **MIT** — veja o arquivo [LICENSE](LICENSE) para detalhes.

---

<div align="center">
  <sub>Desenvolvido por <strong>Luan Silva de Carvalho</strong> (<a href="https://github.com/Luanserph">@Luanserph</a>)</sub>
</div>
