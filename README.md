# Typing Speed Test — AXON

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-black?logo=threedotjs&logoColor=white)

A dark, glassmorphic **typing speed test** layered over a live GPU particle cloud — an AXON-style three.js simulation of ~131,000 particles shaped into a sculpted ring form, stirred in real time by a GPU fluid simulation. The background doesn't just sit there: **it reacts to your typing.**

Part of my daily mini-project streak (Day 5) and the **1000 Projects** ladder.

## ✨ Features

- **Live WPM + accuracy** — timer starts on your first keystroke; results land the moment you finish the sentence
- **Per-character feedback** — every character colours live as you type (correct vs wrong)
- **Keystroke-reactive background** — each key fires a fluid splat into the particle simulation: soft white for correct, lavender for wrong; finish the sentence and the cloud bursts
- **Cursor-stirred particles** — moving the mouse swirls the cloud through the fluid sim; it heals back onto the form within seconds
- **8 built-in practice sentences**, picked at random each round, with one-click Restart
- **Glassmorphism UI** — frosted dark panel floating over the particle field, monospace type throughout

## 🚀 How to Run

Open `index.html` in any modern web browser — no build step. (For the smoothest result, serve it locally, e.g. `npx serve .`)

```bash
git clone https://github.com/prasadkumar13/typing-speed-test.git
```

## 📊 How Scoring Works

- **WPM** = (words in the sentence ÷ seconds taken) × 60
- **Accuracy** = (correct characters ÷ total characters) × 100

## ⚙️ How the Background Works

- A **three.js** point cloud (131,072 particles on desktop, 16,384 on mobile) is simulated on the GPU with ping-pong float textures, pulled onto a signed-distance-function ring form by curl noise and a surface spring
- A classic GPU **fluid simulation** (vorticity, pressure solve, advection) converts cursor movement — and keystrokes — into flow that pushes the particles
- Mouse tracking happens on the **window**, and the canvas has `pointer-events: none`, so the background can never block typing or clicks
- Rendering pauses automatically when the tab is hidden

## 📁 Project Structure

```
├── index.html   # Page markup + three.js CDN
├── style.css    # Glass panel, monospace theme, character states
└── script.js    # Typing engine, scoring, particle + fluid simulation
```

## 👨‍💻 Author

**Prasad Kumar Pradhan** — CSE (AI & ML) undergraduate at GITA Autonomous College, Bhubaneswar.

- GitHub: [@prasadkumar13](https://github.com/prasadkumar13)
- LinkedIn: [prasad-kumar](https://www.linkedin.com/in/prasad-kumar-b47bb7378)
