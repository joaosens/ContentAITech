# ENGINE.md - Motor Cinético e Imersivo (Sens Labs)

## 1. Filosofia de Design e Retenção
O estilo "Developer Brutalism" estático foi descontinuado. A nova diretriz visual é o **2.5D Cinematic Tech**. O objetivo é transformar conteúdo tech/vibecoding em uma experiência de alta dopamina, acessível a qualquer público.

**Pilares Absolutos:**
1. **Zero Frames Estáticos:** A câmera ou os elementos devem estar sempre em micromovimento (Drifting).
2. **Profundidade (Parallax 3D):** O vídeo não é um "canvas plano". É um palco teatral com Fundo (Background), Meio (Midground) e Frente (Foreground).
3. **Tipografia Cinética como Ator Principal:** O texto não fica no rodapé. Ele salta na tela, tem física (bounce) e reage ao áudio e à profundidade.
4. **Conteúdo Curado (Não Scraping Cego):** Foco em Open Source, dicas de Vibecoding e utilitários de alto impacto. Sem jargões corporativos pesados.

---

## 2. Core Engine: Câmera Dinâmica (Panoramismo e Zoom)

Para criar a ilusão de 3D, o Remotion utilizará um `<CameraProvider>` que manipula a escala e a translação do container principal usando `perspective`.

### Regras de Movimento (`<DynamicCamera />`)
*   **Drifting Contínuo:** Um movimento de `Pan` (X/Y) e `Zoom` (Z) imperceptível (ex: escala de 1.0 para 1.05 ao longo de 10 segundos) aplicado via `interpolate` nos frames. O usuário nunca pode sentir que o vídeo parou.
*   **Snap Zoom In/Out (Reativo):** 
    *   *Zoom In:* Acionado bruscamente (duração de 5 a 10 frames com curva `spring`) quando o locutor fala um conceito-chave, focando no rosto do personagem ou no elemento da tela.
    *   *Zoom Out:* Retorno suave para o panorama completo para reestabelecer o contexto (ex: mostrar a mesa inteira).
*   **Shake (Tremor):** Efeito de tremor leve no eixo X/Y aplicado quando palavras de impacto negativo ("Erro", "Lixo", "Gargalo") são ditas.

---

## 3. Layout 2.5D: Construção do Palco (Parallax)

O `<RootComposition />` deve usar CSS puro para criar o efeito de paralaxe espacial. 
*Propriedade CSS Base:* `perspective: 1000px; transform-style: preserve-3d;`

### Camadas Estritas (Z-Index Espacial):
1. **Background (Z: -500px):** Cenários imersivos (céu, paredes, estantes de livros em pixel art/low poly). Move-se muito lentamente com o pan da câmera.
2. **Midground (Z: 0px):** A mesa de trabalho, o monitor, luzes práticas (luminárias com efeito *glow*).
3. **Foreground (Z: 200px a 500px):** O personagem principal (Avatar Pixel Art), ícones flutuantes e a **Tipografia Cinética**. Movem-se rapidamente em relação ao fundo.

---

## 4. Tipografia Cinética e Legendas Dinâmicas

A legenda (`<KineticCaption />`) abandona o modelo "linha estática" e adota o modelo "Word-by-Word Bouncing".

### Regras de Animação de Texto:
*   **Aparecimento (Pop-in):** Cada palavra surge no frame exato ditado pelo `timings.json` da ElevenLabs. O tamanho da fonte sofre um pico de 150% (overshoot) e volta a 100% usando a função `spring()` do Remotion (física de elástico).
*   **Posicionamento Caótico Controlado:** As palavras não nascem em uma linha reta perfeita. Elas têm pequenas variações de ângulo (ex: -2deg a +2deg) e altura (Y) para parecerem orgânicas.
*   **Destaque de Cores (Color-Coding):**
    *   *Branco/Cinza:* Palavras de conexão.
    *   *Laranja/Vermelho:* Dores, problemas, alertas.
    *   *Verde/Azul Cyan:* Soluções, ferramentas, vitórias.
*   **Sumisso Rápido:** A tela não pode acumular mais de 3 a 5 palavras simultâneas. Palavras antigas ganham opacidade 0 e scale 0 rapidamente.

---

## 5. Componentes Visuais e Assets

*   **`<PixelCharacter />`:** Sprite sheets em pixel art (idle, talking, pointing). O loop de animação de "fala" é ativado baseado na presença de volume no áudio.
*   **`<FloatingUI />`:** Telas de chat, blocos de código ou notificações que entram na tela em 3D, rotacionando sutilmente nos eixos X e Y para provar que estão em um ambiente tridimensional.
*   **`<VFX />`:**
    *   *Glitch:* Transição rápida com aberração cromática (separação de canais RGB) e faixas de ruído.
    *   *Wipe Pixelado:* Transição de cena usando blocos de pixels que preenchem a tela.
    *   *Glow/Particle:* Partículas subindo na tela para preencher espaços vazios e dar vida à luz das telas.

---

## 6. A Nova Estrutura de Orquestração (JSON do LLM)

O LLM agora atua como um verdadeiro **Diretor de Cinema**. O JSON gerado por ele no `src/orchestration/llm.ts` deve comandar não apenas o texto, mas os eventos da Engine.

**Novo Schema Exigido:**
```json
{
  "title": "A Morte dos SaaS Caros",
  "audio_script": "O texto completo para a ElevenLabs ler fluido sem interrupções.",
  "camera_events": [
    {
      "trigger_word_index": 5,
      "action": "zoom_in",
      "target": "character"
    },
    {
      "trigger_word_index": 12,
      "action": "pan_right",
      "target": "monitor"
    }
  ],
  "visual_events": [
    {
      "trigger_word_index": 5,
      "component": "floating_icon",
      "asset": "claude_logo"
    },
    {
      "trigger_word_index": 20,
      "component": "ui_notification",
      "text": "Comenta SKILL"
    }
  ],
  "highlight_words": [
    { "word": "lixo", "color": "#FF4444" },
    { "word": "Skill", "color": "#50FA7B" }
  ]
}
```
*Nota: O `trigger_word_index` mapeia o evento visual para a milissegundo exato usando o array de palavras retornado pela ElevenLabs.*

---

## 7. Regras de Transição e Pacing (Ritmo)

*   **Retenção dos 3 Segundos:** O primeiro frame não pode ser escuro. Deve começar no meio de uma ação (in media res), com um "Zoom Out" rápido e a primeira palavra já explodindo na tela.
*   **Flash Cuts:** Cortes secos sem transição longa. Mudar o cenário (Background) a cada 8-12 segundos para manter o olho do usuário engajado.
*   **Efeitos Sonoros (SFX):** (Implementação futura no Remotion) O script deve mapear sons de *Whoosh* (pan de câmera), *Pop* (surgimento de palavras chave) e *Keyboard* (digitação).

---

## 8. Variáveis de Ambiente Necessárias (.env)

Para apoiar essa nova flexibilidade, adicione ao sistema:

```env
GROQ_SYSTEM_PROMPT="Você é um Diretor de Arte e Copywriter focado em viralização no TikTok/Reels. O nicho é 'Vibecoding, ferramentas Open Source e alavancagem'. Sua linguagem é acessível, rápida e instigante. NUNCA use jargões complexos de infraestrutura. Gere o JSON roteirizando movimentos de câmera e texto saltitante."
```