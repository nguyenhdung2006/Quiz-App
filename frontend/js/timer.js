/* global checkAnswer, finishQuiz, hintTimer:writable, index:writable, loadQuestion, progress, questionTime, questionTimer:writable, quizData, selected, showThinkHint, timeLeft:writable */
function startHintTimer() {
clearTimeout(hintTimer);
const generation = window.getQuizGeneration();

hintTimer = setTimeout(() => {
if (window.isCurrentQuizGeneration(generation) && !selected && window.quizCanShowThinkHint?.()) {
showThinkHint("Hmm... choose one before moving on.");
}
}, 10000);
}

function updateTimerUI() {
let t = document.getElementById("timer");

if (t) {
t.innerText = "Time " + timeLeft;
}
}

function startQuestionTimer() {
clearInterval(questionTimer);
const generation = window.getQuizGeneration();

timeLeft = questionTime;
updateTimerUI();

const timer = setInterval(() => {
if (!window.isCurrentQuizGeneration(generation) || !window.isQuizActive?.()) {
clearInterval(timer);
return;
}
timeLeft--;

if (timeLeft <= 3) {
document.getElementById("timer").classList.add("timerDanger");
}

updateTimerUI();

if (timeLeft <= 0) {
clearInterval(timer);

if (index === quizData.length - 1) {
progress.style.width = "100%";
}
window.handleQuizQuestionTimeout();
}
}, 1000);
questionTimer = timer;
}
