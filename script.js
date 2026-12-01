const SENTENCES = [
  "The quick brown fox jumps over the lazy dog near the quiet river.",
  "Clean code always looks like it was written by someone who cares.",
  "Practice every day and your fingers will find the keys naturally.",
  "Small consistent improvements lead to remarkable results over time.",
  "Debugging is twice as hard as writing the code in the first place.",
  "A good developer tests edge cases before shipping anything to users.",
  "Focus on accuracy first and speed will follow with steady rhythm.",
  "Simplicity is the soul of efficiency in both design and software."
];

const sentenceBox = document.getElementById("sentence-box");
const typingInput = document.getElementById("typing-input");
const resultsBox = document.getElementById("results");
const wpmValue = document.getElementById("wpm-value");
const accuracyValue = document.getElementById("accuracy-value");
const timeValue = document.getElementById("time-value");
const restartBtn = document.getElementById("restart-btn");

let currentSentence = "";
let startTime = null;
let isFinished = false;

function pickRandomSentence() {
  let next = SENTENCES[Math.floor(Math.random() * SENTENCES.length)];
  if (SENTENCES.length > 1 && next === currentSentence) {
    next = SENTENCES[(SENTENCES.indexOf(next) + 1) % SENTENCES.length];
  }
  return next;
}

function renderSentence(sentence) {
  sentenceBox.innerHTML = "";
  for (const char of sentence) {
    const span = document.createElement("span");
    span.textContent = char;
    sentenceBox.appendChild(span);
  }
}

function resetTest() {
  currentSentence = pickRandomSentence();
  startTime = null;
  isFinished = false;
  renderSentence(currentSentence);
  typingInput.value = "";
  typingInput.disabled = false;
  resultsBox.classList.add("hidden");
  wpmValue.textContent = "0";
  accuracyValue.textContent = "0%";
  timeValue.textContent = "0.0s";
  typingInput.focus();
}

typingInput.addEventListener("input", () => {
  if (isFinished) return;

  const typed = typingInput.value;

  // Start the timer on the user's first keystroke
  if (startTime === null && typed.length > 0) {
    startTime = performance.now();
  }

  const spans = sentenceBox.querySelectorAll("span");
  let correctCount = 0;

  spans.forEach((span, index) => {
    const typedChar = typed[index];
    if (typedChar === undefined) {
      span.classList.remove("correct", "wrong");
    } else if (typedChar === currentSentence[index]) {
      span.classList.add("correct");
      span.classList.remove("wrong");
      correctCount++;
    } else {
      span.classList.add("wrong");
      span.classList.remove("correct");
    }
  });

  if (typed.length >= currentSentence.length) {
    isFinished = true;
    typingInput.disabled = true;

    const elapsedSeconds = Math.max((performance.now() - startTime) / 1000, 0.01);
    const wordCount = currentSentence.trim().split(/\s+/).length;
    const wpm = Math.round((wordCount / elapsedSeconds) * 60);
    const accuracy = Math.round((correctCount / currentSentence.length) * 100);

    wpmValue.textContent = String(wpm);
    accuracyValue.textContent = `${accuracy}%`;
    timeValue.textContent = `${elapsedSeconds.toFixed(1)}s`;
    resultsBox.classList.remove("hidden");
  }
});

restartBtn.addEventListener("click", resetTest);

resetTest();
