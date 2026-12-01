# Typing Speed Test — AXON

A dark, glassmorphic typing speed test web page layered over a live GPU particle cloud and fluid cursor simulation.

## How to Use

1. Open `index.html` in any modern web browser (or serve it locally).
2. Click into the input field and start typing the displayed sentence — the timer starts on your first keystroke.
3. Each keystroke stirs the particle cloud around the panel (soft white for correct characters, lavender for mistakes), and completing the sentence triggers a celebratory burst and displays your WPM, accuracy, and elapsed time.
4. Click **Restart Test** for a new random sentence.

## Calculations

- **WPM:** `(number of words in the sentence / seconds taken) × 60`, rounded to the nearest whole number.
- **Accuracy:** `(correct characters / total characters) × 100`, rounded to the nearest percentage.

## Background Credit

The live GPU particle cloud and fluid cursor/keystroke simulation is an AXON-style `three.js` particle and ping-pong FBO fluid simulation.
