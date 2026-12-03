# Agent Skill: Cinematic Engine 2.5D
**Objective:** Padronizar todas as composições Remotion da Sens Labs com profundidade espacial real (2.5D), câmera dinâmica via `spring()`, camadas parallax compensadas e tipografia cinética brutalista voltada à retenção máxima.

## Instructions

- **Palco 3D Obrigatório (`perspective: 1000px`):**
  - Toda cena do palco visual deve ser renderizada dentro de um container raiz com `perspective: 1000px` e `perspectiveOrigin: '50% 45%'`.
  - O palco interno animado pela câmera e todos os containers de cena devem declarar `transformStyle: 'preserve-3d'`. É proibido empilhar a cena principal em 2D plano.

- **Camadas de Profundidade (`transform: translateZ()`):**
  - **Background (`-600px`):** `NeonGrid` em perspectiva no piso com movimento contínuo.
  - **Far (`-250px`):** `FloatingGlyphs` / partículas técnicas determinísticas em baixa opacidade.
  - **Mid (`0px`):** `AssetLayer` (`TerminalWindow`, `CodeBlock`, `BrowserPreview` ou variação de ícones).
  - **Front (`+180px`):** `KineticText3D` com a headline da cena em destaque.
  - HUD superior e legendas inferiores (`KineticCaption`) ficam **fora** da câmera (screen space) para manter 100% de legibilidade.

- **Compensação de Parallax:**
  - Toda camada dentro de `<ParallaxContainer depth={d}>` aplica `translateZ(${d}px) scale(${(1000 - d) / 1000})` para preservar a escala aparente na posição neutra enquanto gera paralaxe verdadeira quando a câmera translada ou rotaciona.

- **Câmera Dinâmica (somente `spring()`):**
  - Proibido usar tweens lineares para movimento de câmera. Use `spring({ frame: frame - scene.from, fps, config: { damping: 26, stiffness: 60, mass: 1 } })` reiniciado a cada cena do storyboard.
  - Ações suportadas:
    - `zoom_in`: `scale` `1 -> 1.18`, `z` `0 -> 120`
    - `zoom_out`: `scale` `1.18 -> 1`, `z` `120 -> 0`
    - `pan_right`: `x` `+140 -> -140`
    - `pan_left`: `x` `-140 -> +140`
    - `dolly_in`: `z` `0 -> 220`, `rotateX` `6deg -> 0deg`
    - `static`: transformações neutras (mantendo apenas micro-drift)
  - Aplique micro-drift orgânico contínuo (`rotateY = Math.sin(frame / 45) * 1.5` deg) em todas as cenas para evitar quadros estáticos.

- **Tipografia Cinética 3D (Bounce-in + Color-coding):**
  - Cada palavra entra com stagger de `3` frames usando `spring({ damping: 9, stiffness: 180, mass: 0.6 })`, animando de `translateZ(-300px) rotateX(35deg)` até `0`.
  - Palavras presentes em `highlight_keywords` alternam entre `#50FA7B` (verde) e `#FF79C6` (rosa) com `textShadow` glow (`0 0 24px <cor>`). Palavras comuns usam `#F8F8F2`.
  - Extrusão 3D falsa via `text-shadow` empilhado (offsets `1px..6px` em `#1E1F29` / `#282A36`).

- **Transições, Estética, Determinismo e Performance:**
  - Cada cena faz fade-in de `opacity: 0 -> 1` nos primeiros `8` frames junto ao reinício da mola da câmera.
  - Paleta estrita **Developer Brutalism**: `#18181B` (Zinc), `#282A36` (Dracula), `#44475A`, `#50FA7B`, `#FF79C6`, `#BD93F9`, fonte `Fira Code`. Proibido emojis ou estética infantil.
  - Toda aleatoriedade deve usar `random(seed)` do Remotion; nunca use `Math.random()`.
  - Limite estrito de performance: máximo de `4` camadas parallax por cena e até `24` partículas.
