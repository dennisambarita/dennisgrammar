'use strict';
let audioCtx   = null;
let masterGain = null;
let sfxGain    = null;       
let musicPlaying   = false;
let loopRunning    = false;
let musicScheduler = null;

/** Lazy-init AudioContext */
function getAudioCtx() {
  if (!audioCtx) {
    audioCtx   = new (window.AudioContext || window.webkitAudioContext)();

  
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.28;         
    masterGain.connect(audioCtx.destination);

   
    sfxGain = audioCtx.createGain();
    sfxGain.gain.value = 1.0;           
    sfxGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function noteToFreq(note) {
  const BASE = { C:0,D:2,E:4,F:5,G:7,A:9,B:11 };
  const m = note.match(/([A-G]b?)(\d)/);
  if (!m) return 440;
  let semi = BASE[m[1][0]];
  if (m[1][1] === 'b') semi -= 1;
  const oct = parseInt(m[2]);
  return 440 * Math.pow(2, (semi - 9 + (oct - 4) * 12) / 12);
}

/**
 * Schedule a single tone on the SFX bus (loud) or BGM bus (soft).
 * @param {number}  freq
 * @param {number}  startTime   - AudioContext time
 * @param {number}  duration    - seconds
 * @param {string}  type        - oscillator type
 * @param {number}  gainVal     - peak gain
 * @param {boolean} isBgm       - route to BGM bus if true
 */
function playTone(freq, startTime, duration, type = 'sine', gainVal = 0.4, isBgm = false) {
  const ctx  = getAudioCtx();
  const dest = isBgm ? masterGain : sfxGain;

  const osc = ctx.createOscillator();
  const g   = ctx.createGain();

  osc.type          = type;
  osc.frequency.value = freq;

  g.gain.setValueAtTime(0, startTime);
  g.gain.linearRampToValueAtTime(gainVal, startTime + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 0.92);

  osc.connect(g);
  g.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

// ── BACKGROUND MUSIC ────────────────────────────────────────
const MELODY_NOTES = [
  {note:'C5',dur:0.25},{note:'E5',dur:0.25},{note:'G5',dur:0.25},{note:'E5',dur:0.25},
  {note:'D5',dur:0.25},{note:'F5',dur:0.25},{note:'A5',dur:0.25},{note:'F5',dur:0.25},
  {note:'C5',dur:0.25},{note:'G4',dur:0.25},{note:'E5',dur:0.5},
  {note:'G5',dur:0.25},{note:'E5',dur:0.25},{note:'D5',dur:0.25},{note:'C5',dur:0.25},
  {note:'A4',dur:0.25},{note:'C5',dur:0.25},{note:'E5',dur:0.25},{note:'G5',dur:0.25},
  {note:'F5',dur:0.25},{note:'D5',dur:0.25},{note:'B4',dur:0.25},{note:'G4',dur:0.25},
  {note:'C5',dur:0.5}, {note:'E5',dur:0.25},{note:'G5',dur:0.25},
  {note:'A5',dur:0.25},{note:'G5',dur:0.25},{note:'E5',dur:0.25},{note:'C5',dur:0.25},
  {note:'D5',dur:0.5}, {note:'F5',dur:0.5},
  {note:'G5',dur:1.0},
];
const BASS_NOTES = [
  {note:'C3',dur:0.5},{note:'G3',dur:0.5},
  {note:'A3',dur:0.5},{note:'F3',dur:0.5},
  {note:'C3',dur:0.5},{note:'E3',dur:0.5},
  {note:'F3',dur:0.5},{note:'G3',dur:0.5},
  {note:'C3',dur:0.5},{note:'G3',dur:0.5},
  {note:'A3',dur:0.5},{note:'F3',dur:0.5},
  {note:'C3',dur:0.5},{note:'G3',dur:0.5},
  {note:'F3',dur:0.5},{note:'C3',dur:0.5},
];
const BEAT = 0.72; // seconds per quarter note (≈ 83 BPM)

function scheduleLoop(startAt) {
  if (!loopRunning) return;

  let t = startAt;
  // Melody — triangle (bright, airy)
  MELODY_NOTES.forEach(({ note, dur }) => {
    playTone(noteToFreq(note), t, dur * BEAT * 0.85, 'triangle', 0.10, true);
    t += dur * BEAT;
  });

  // Bass — sine (warm, round)
  let tb = startAt;
  BASS_NOTES.forEach(({ note, dur }) => {
    playTone(noteToFreq(note), tb, dur * BEAT * 1.05, 'sine', 0.09, true);
    tb += dur * BEAT;
  });

  // Chime layer
  const CHIMES = ['C5','E5','G5','C6','G5','E5'];
  let tc = startAt + BEAT * 0.5;
  CHIMES.forEach(note => {
    playTone(noteToFreq(note), tc, 0.18, 'sine', 0.05, true);
    tc += BEAT * 2;
  });

  const loopLen = MELODY_NOTES.reduce((s, n) => s + n.dur, 0) * BEAT;
  musicScheduler = setTimeout(
    () => scheduleLoop(getAudioCtx().currentTime + 0.05),
    (loopLen - 0.2) * 1000
  );
}

function startMusic() {
  if (loopRunning) return;
  loopRunning  = true;
  musicPlaying = true;
  scheduleLoop(getAudioCtx().currentTime + 0.1);
  updateMusicBtn();
}

function stopMusic() {
  loopRunning  = false;
  musicPlaying = false;
  clearTimeout(musicScheduler);
  updateMusicBtn();
}

function toggleMusic() {
  musicPlaying ? stopMusic() : startMusic();
}

function updateMusicBtn() {
  const btn = document.getElementById('musicToggle');
  btn.textContent = musicPlaying ? '🎵' : '🔇';
  btn.classList.toggle('muted', !musicPlaying);
  btn.title = musicPlaying ? 'Music ON — click to mute' : 'Music OFF — click to play';
}

// ── SOUND EFFECTS ────────────────────────────────────────────
// All SFX route through sfxGain which sits at 1.0 (louder than BGM)

/** Bubbly pop when selecting a word */
function sfxPop() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  // Two-layer: pitch-slide + click transient
  playTone(700, t,        0.10, 'sine',     0.55);
  playTone(380, t + 0.04, 0.12, 'triangle', 0.30);
}

/** Correct answer — happy ascending chime */
function sfxCorrect() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [523.25, 659.25, 783.99].forEach((f, i) =>
    playTone(f, t + i * 0.10, 0.28, 'triangle', 0.50)
  );
  // Shimmer top
  playTone(1046.5, t + 0.32, 0.30, 'sine', 0.22);
}

/** Wrong answer — soft wobbly buzz */
function sfxWrong() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g   = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(190, t);
  osc.frequency.setValueAtTime(150, t + 0.09);
  osc.frequency.setValueAtTime(120, t + 0.18);
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  osc.connect(g); g.connect(sfxGain);
  osc.start(t); osc.stop(t + 0.35);
}

/** Combo streak — big fanfare */
function sfxCombo() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
    playTone(f, t + i * 0.08, 0.38, 'triangle', 0.45)
  );
  [1760, 2093, 2637].forEach((f, i) =>
    playTone(f, t + 0.42 + i * 0.07, 0.20, 'sine', 0.20)
  );
}

/** Soft UI click (buttons) */
function sfxClick() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  playTone(820, t,        0.05, 'sine', 0.40);
  playTone(410, t + 0.04, 0.06, 'sine', 0.20);
}

/** Skip — whoosh descend */
function sfxSkip() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g   = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(480, t);
  osc.frequency.exponentialRampToValueAtTime(200, t + 0.18);
  g.gain.setValueAtTime(0.40, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(g); g.connect(sfxGain);
  osc.start(t); osc.stop(t + 0.25);
}

/** Hint — twinkle */
function sfxHint() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [880, 1108, 1320, 1760].forEach((f, i) =>
    playTone(f, t + i * 0.07, 0.20, 'sine', 0.35)
  );
}

/** Level start — ascending fanfare */
function sfxLevelStart() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [392, 523.25, 659.25, 783.99].forEach((f, i) =>
    playTone(f, t + i * 0.12, 0.32, 'triangle', 0.45)
  );
  [783.99, 1046.5].forEach((f, i) =>
    playTone(f, t + 0.52 + i * 0.10, 0.40, 'triangle', 0.50)
  );
}

/** Jar undo — mini reverse pop */
function sfxRemove() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  playTone(300, t,        0.08, 'sine', 0.40);
  playTone(180, t + 0.06, 0.08, 'sine', 0.25);
}

/** End — victory fanfare */
function sfxEndWin() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [523.25, 659.25, 783.99, 659.25, 783.99, 1046.5].forEach((f, i) =>
    playTone(f, t + i * 0.15, 0.38, 'triangle', 0.50)
  );
}

/** End — gentle descend */
function sfxEndLose() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  [523.25, 415.3, 329.63, 261.63].forEach((f, i) =>
    playTone(f, t + i * 0.18, 0.32, 'triangle', 0.40)
  );
}

/** Tick when time < 30s */
function sfxTimeWarn() {
  const ctx = getAudioCtx();
  const t   = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g   = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = 500;
  g.gain.setValueAtTime(0.20, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(g); g.connect(sfxGain);
  osc.start(t); osc.stop(t + 0.08);
}

// ============================================================
// 🎨  GAME DATA
// ============================================================

const TENSE_STYLE = {
  'Simple Present':     { bg:'#FFE4F2', color:'#E8438F', border:'#FFB3D9' },
  'Simple Past':        { bg:'#E9D5FF', color:'#9333EA', border:'#C084FC' },
  'Present Continuous': { bg:'#D6FAF0', color:'#059669', border:'#5DDBB0' },
  'Future Tense':       { bg:'#FFF3A8', color:'#B45309', border:'#FFD700' },
  'Present Perfect':    { bg:'#DBEAFE', color:'#1D4ED8', border:'#70D7FF' },
  'Fill in the Blank':  { bg:'#FFF3A8', color:'#92400E', border:'#FFE566' },
};

const allQuestions = [
  // ── BEGINNER ──────────────────────────────────────────────
  {level:'beginner',type:'arrange',tense:'Simple Present',
   words:['I','eat','rice','every day'],answer:['I','eat','rice','every day'],decoys:['eating','ate'],
   clue:'Put the words in the right order.',
   hint:'Simple Present tells us what someone does regularly. Use the base verb: eat, play, go.',
   tip:'💡 Simple Present: Subject + Verb (base form). Example: "I eat" / "She eats"'},
  {level:'beginner',type:'arrange',tense:'Simple Present',
   words:['She','likes','chocolate','very much'],answer:['She','likes','chocolate','very much'],decoys:['like','liked'],
   clue:'Put the words in the right order.',
   hint:'When the subject is he/she/it, add -s to the verb. "Like" becomes "likes".',
   tip:'💡 He/She/It → verb + s/es. "She likes", "He goes", "It rains"'},
  {level:'beginner',type:'arrange',tense:'Simple Past',
   words:['We','played','football','yesterday'],answer:['We','played','football','yesterday'],decoys:['play','plays'],
   clue:'Put the words in the right order.',
   hint:'Simple Past tells us what happened before now. Add -ed to regular verbs: play → played.',
   tip:'💡 Simple Past: Subject + Verb-ed. "played", "cooked", "watched"'},
  {level:'beginner',type:'arrange',tense:'Simple Past',
   words:['He','went','to school','this morning'],answer:['He','went','to school','this morning'],decoys:['go','goes'],
   clue:'Put the words in the right order.',
   hint:'"Go" is an irregular verb. Its past form is "went", not "goed". Watch out!',
   tip:'💡 Irregular verbs change completely: go→went, eat→ate, see→saw'},
  {level:'beginner',type:'arrange',tense:'Future Tense',
   words:['I','will','buy','new shoes'],answer:['I','will','buy','new shoes'],decoys:['bought','buying'],
   clue:'Put the words in the right order.',
   hint:'Future tense uses "will" before the base verb. Always use the base verb after "will".',
   tip:'💡 Future: Subject + will + base verb. "I will go", "She will eat"'},
  {level:'beginner',type:'arrange',tense:'Future Tense',
   words:['They','will','visit','Grandma','tomorrow'],answer:['They','will','visit','Grandma','tomorrow'],decoys:['visited','visiting'],
   clue:'Put the words in the right order.',
   hint:'"Tomorrow" is a clue that this is a future sentence. Use "will + base verb".',
   tip:'💡 Time words for future: tomorrow, next week, soon, later'},
  {level:'beginner',type:'arrange',tense:'Present Continuous',
   words:['She','is','reading','a book'],answer:['She','is','reading','a book'],decoys:['reads','read'],
   clue:'Put the words in the right order.',
   hint:'Present Continuous = am/is/are + verb-ing. It means something is happening RIGHT NOW.',
   tip:'💡 Present Continuous: Subject + am/is/are + verb-ing'},
  {level:'beginner',type:'arrange',tense:'Present Continuous',
   words:['They','are','playing','in the garden'],answer:['They','are','playing','in the garden'],decoys:['play','played'],
   clue:'Put the words in the right order.',
   hint:'"They" needs "are" (not is). They are + verb-ing.',
   tip:'💡 I = am | He/She/It = is | We/You/They = are'},
  {level:'beginner',type:'arrange',tense:'Simple Past',
   words:['Mom','cooked','dinner','last night'],answer:['Mom','cooked','dinner','last night'],decoys:['cook','cooking'],
   clue:'Put the words in the right order.',
   hint:'"Last night" tells us this happened in the past. Use "cooked" (past tense of cook).',
   tip:'💡 Time words for past: yesterday, last night, ago, last week'},
  {level:'beginner',type:'arrange',tense:'Simple Present',
   words:['My dog','runs','in the park'],answer:['My dog','runs','in the park'],decoys:['run','running'],
   clue:'Put the words in the right order.',
   hint:'"My dog" = he/she/it → add -s to the verb. Run → runs.',
   tip:'💡 "My dog" counts as he/she/it — so add -s: runs, eats, sleeps'},

  // ── EXPLORER ─────────────────────────────────────────────
  {level:'explorer',type:'arrange',tense:'Simple Present',
   words:['My father','works','at a hospital','every day'],answer:['My father','works','at a hospital','every day'],decoys:['work','working','worked'],
   clue:'Watch the subject — does the verb need an -s?',
   hint:'"My father" is one person (he/she/it), so "work" becomes "works".',
   tip:'💡 He/She/It + verb+s → "My father works", "My sister reads"'},
  {level:'explorer',type:'arrange',tense:'Present Continuous',
   words:['The baby','is','crying','right now'],answer:['The baby','is','crying','right now'],decoys:['cries','cried','are'],
   clue:'"Right now" is a big hint! What tense uses "is/are + -ing"?',
   hint:'"Right now" means something is happening at this moment → Present Continuous.',
   tip:'💡 Clue words for Present Continuous: right now, at the moment, currently'},
  {level:'explorer',type:'arrange',tense:'Future Tense',
   words:['We','are going to','watch','a movie'],answer:['We','are going to','watch','a movie'],decoys:['watched','watching','will watch'],
   clue:'"Are going to" is another way to say something will happen soon.',
   hint:'"Be going to" = plan for the future. "Are going to watch" = we planned to watch.',
   tip:'💡 Two ways to say future: "will + verb" OR "am/is/are going to + verb"'},
  {level:'explorer',type:'fill',tense:'Fill in the Blank',
   sentence:'She ___ breakfast every morning.',options:['eats','eat','eating','ate','is eat'],answer:'eats',
   clue:'Choose the correct word for the blank.',
   hint:'"She" = he/she/it, so the verb needs -s. And "every morning" = Simple Present.',
   tip:'💡 Every morning / every day = Simple Present. She eats, He drinks'},
  {level:'explorer',type:'fill',tense:'Fill in the Blank',
   sentence:'Look! The kids ___ in the yard.',options:['are playing','play','played','is playing','plays'],answer:'are playing',
   clue:'The word "Look!" is a hint — what is happening right now?',
   hint:'"Look!" means we can see it happening right now → Present Continuous. "Kids" = they → "are playing".',
   tip:'💡 "Look!" or "Listen!" = things happening now → use is/are + -ing'},
  {level:'explorer',type:'arrange',tense:'Simple Past',
   words:['My friend','called','me','last Sunday'],answer:['My friend','called','me','last Sunday'],decoys:['call','calls','calling'],
   clue:'"Last Sunday" tells us when — what tense uses past time words?',
   hint:'"Last Sunday" = past. Regular verb "call" → "called" (+ed).',
   tip:'💡 Regular past: add -ed. call→called, watch→watched, visit→visited'},
  {level:'explorer',type:'fill',tense:'Fill in the Blank',
   sentence:'I ___ happy because I passed the test!',options:['am','is','are','be','was'],answer:'am',
   clue:'What form of "to be" goes with "I"?',
   hint:'"I" always uses "am". I am happy, I am tired, I am hungry.',
   tip:'💡 To be: I=am | He/She/It=is | We/You/They=are'},
  {level:'explorer',type:'arrange',tense:'Present Continuous',
   words:['Dad','is','fixing','the car'],answer:['Dad','is','fixing','the car'],decoys:['fix','fixes','fixed','are'],
   clue:'Dad = one person. Which "to be" goes with one person?',
   hint:'"Dad" = one person = he/she/it → use "is". "is fixing" = right now.',
   tip:'💡 One person (he/she/it) → is + verb-ing'},
  {level:'explorer',type:'fill',tense:'Fill in the Blank',
   sentence:'Yesterday, we ___ to the beach.',options:['went','go','goes','going','will go'],answer:'went',
   clue:'"Yesterday" tells you this is about the past.',
   hint:'"Go" is irregular. Past of go = "went". Not "goed"!',
   tip:'💡 Irregular past verbs: go→went | come→came | eat→ate | see→saw'},
  {level:'explorer',type:'arrange',tense:'Future Tense',
   words:['I','will','study','English','tonight'],answer:['I','will','study','English','tonight'],decoys:['studied','studying','would'],
   clue:'"Tonight" is a future time word. What comes after "will"?',
   hint:'Always use the base verb after "will". study → "will study" (not "will studied").',
   tip:'💡 After "will" → always base verb. will study ✅ | will studied ❌'},

  // ── CHALLENGER ────────────────────────────────────────────
  {level:'challenger',type:'fill',tense:'Present Continuous',
   sentence:'The students ___ attention in class.',options:['are paying','pay','paid','is paying','were paying'],answer:'are paying',
   clue:'More than one student = "they". What is the correct form?',
   hint:'"The students" = they → "are paying". Present Continuous for right now.',
   tip:'💡 Students (plural/they) → are + verb-ing'},
  {level:'challenger',type:'arrange',tense:'Simple Past',
   words:['She','saw','a beautiful butterfly','in the garden'],answer:['She','saw','a beautiful butterfly','in the garden'],decoys:['see','sees','seeing'],
   clue:'"See" is irregular. Do you know its past form?',
   hint:'"See" → past form is "saw". Not "seed" or "seen".',
   tip:'💡 see→saw | buy→bought | take→took | make→made'},
  {level:'challenger',type:'fill',tense:'Simple Past',
   sentence:'Last year, my family ___ a new house.',options:['bought','buy','buys','buying','have bought'],answer:'bought',
   clue:'"Last year" = past. "Buy" is irregular!',
   hint:'"Buy" → past = "bought". "Last year" confirms Simple Past.',
   tip:'💡 buy→bought | bring→brought | think→thought'},
  {level:'challenger',type:'arrange',tense:'Future Tense',
   words:['She','is going to','learn','how to cook'],answer:['She','is going to','learn','how to cook'],decoys:['learns','learned','will learning','was going to'],
   clue:'Use "is going to" for a planned future action.',
   hint:'"Is going to learn" = she has a plan to learn. After "going to" → base verb.',
   tip:'💡 am/is/are going to + base verb = planned future'},
  {level:'challenger',type:'fill',tense:'Simple Present',
   sentence:'The sun ___ in the east every morning.',options:['rises','rise','rose','is rising','will rise'],answer:'rises',
   clue:'This is a fact that is always true. Which tense do we use for facts?',
   hint:'Facts and things that are always true use Simple Present. "The sun" = it → rises.',
   tip:'💡 Simple Present = facts & habits. "Water boils at 100°C." "The earth moves."'},
  {level:'challenger',type:'fill',tense:'Present Continuous',
   sentence:"Don't make noise! The baby ___.",options:['is sleeping','sleeps','slept','are sleeping','sleep'],answer:'is sleeping',
   clue:'"Don\'t make noise!" — something is happening right now.',
   hint:'"Right now the baby is sleeping" → Present Continuous. Baby = he/she → "is sleeping".',
   tip:'💡 Present Continuous = happening at this exact moment'},
  {level:'challenger',type:'arrange',tense:'Simple Present',
   words:['My parents','always','drink','tea','in the morning'],answer:['My parents','always','drink','tea','in the morning'],decoys:['drinks','drank','drinking'],
   clue:'"Always" is a clue. My parents = they → no -s on the verb!',
   hint:'"My parents" = they (plural) → use base verb "drink", not "drinks".',
   tip:'💡 Frequency words (always, usually, often) → Simple Present'},
  {level:'challenger',type:'fill',tense:'Simple Past',
   sentence:'I ___ very tired after running for an hour.',options:['felt','feel','feels','am feeling','feeling'],answer:'felt',
   clue:'This happened in the past. "Feel" is irregular.',
   hint:'"Feel" → past = "felt". After running (past event) = I felt tired.',
   tip:'💡 feel→felt | keep→kept | sleep→slept | meet→met'},
  {level:'challenger',type:'arrange',tense:'Present Continuous',
   words:['It','is','snowing','outside'],answer:['It','is','snowing','outside'],decoys:['snows','snowed','are','snow'],
   clue:'"Outside right now" — what is the weather doing at this moment?',
   hint:'"It is snowing" = happening right now outside. It → is + verb-ing.',
   tip:'💡 Weather in continuous: It is raining / snowing / blowing'},
  {level:'challenger',type:'fill',tense:'Future Tense',
   sentence:"Don't worry — I ___ you with your homework.",options:['will help','help','helped','am helping','helps'],answer:'will help',
   clue:'This is a promise about the future.',
   hint:'Making a promise or offer about the future → "will + base verb". "I will help you."',
   tip:'💡 Promises & offers use "will": I will help, I will call you, I will be there'},
];

// ── GAME CONFIG ──────────────────────────────────────────────
const LEVEL_CONFIG = {
  beginner:   { time: 360, qs: 10, label: 'Beginner 🌱',  penalty: 5  },
  explorer:   { time: 240, qs: 10, label: 'Explorer 🔍',   penalty: 8  },
  challenger: { time: 180, qs: 10, label: 'Challenger 🌟', penalty: 12 },
};
const JAR_COLORS = [
  { top:'#FF8EC9', bot:'#FF5BA4' },
  { top:'#7DE8C5', bot:'#3DC4A0' },
  { top:'#B9A4FF', bot:'#9168F5' },
  { top:'#FFD98A', bot:'#FFB020' },
  { top:'#80DDFF', bot:'#38B6E8' },
];
const OOPS_MSGS = [
  '💛 Almost! Try again!',
  '🌸 Not quite — you got this!',
  '💪 Don\'t give up!',
  '🍬 So close! Check the hint!',
  '😊 Keep trying, you\'ll get it!',
  '🌈 One more try!',
];

// ── STATE ────────────────────────────────────────────────────
let level = 'beginner', score = 0, timer = 0, combo = 0;
let correctCount = 0, wrongCount = 0;
let currentIndex = 0, questions = [], selectedWords = [], maxSlots = 4;
let gameTimer = null, hintOpen = false;

// ============================================================
// 🎮  GAME LOGIC
// ============================================================

function pickQuestions(lvl) {
  const pool = allQuestions.filter(q => q.level === lvl);
  return [...pool].sort(() => Math.random() - 0.5).slice(0, LEVEL_CONFIG[lvl].qs);
}

function startGame(lvl) {
  sfxLevelStart();
  level        = lvl;
  const cfg    = LEVEL_CONFIG[lvl];
  timer        = cfg.time;
  questions    = pickQuestions(lvl);
  currentIndex = 0; score = 0; combo = 0; correctCount = 0; wrongCount = 0;

  document.getElementById('menu').style.display = 'none';
  document.getElementById('game').style.display = 'block';
  document.getElementById('levelDisplay').textContent = cfg.label;

  updateHUD();
  loadQuestion();

  gameTimer = setInterval(() => {
    timer--;
    const el = document.getElementById('timeDisplay');
    el.textContent = timer;
    if (timer <= 30) {
      el.classList.add('time-warn');
      if (timer % 5 === 0) sfxTimeWarn();
    } else {
      el.classList.remove('time-warn');
    }
    if (timer <= 0) endGame(false);
  }, 1000);
}

function updateHUD() {
  document.getElementById('scoreDisplay').textContent = score;
  document.getElementById('qDisplay').textContent     = `${currentIndex + 1}/${questions.length}`;
  document.getElementById('progressBar').style.width  = (currentIndex / questions.length * 100) + '%';
}

function loadQuestion() {
  if (currentIndex >= questions.length) { endGame(true); return; }
  const q       = questions[currentIndex];
  selectedWords = [];
  hintOpen      = false;

  document.getElementById('hintBox').classList.remove('show');
  document.getElementById('tipStrip').style.display = 'flex';
  document.getElementById('tipText').textContent    = q.tip;

  const fb = document.getElementById('feedback');
  fb.textContent = ''; fb.className = 'feedback-strip';

  const badge = document.getElementById('tenseBadge');
  const ts    = TENSE_STYLE[q.tense] || { bg:'#FFE4F2', color:'#E8438F', border:'#FFB3D9' };
  badge.textContent   = q.tense;
  badge.style.background  = ts.bg;
  badge.style.color       = ts.color;
  badge.style.border      = '2px solid ' + ts.border;

  document.getElementById('challengeTitle').textContent =
    q.type === 'fill' ? 'Fill in the blank! 🫧' : 'Pop the words in order! 🍬';
  document.getElementById('challengeSub').textContent = q.clue;

  const fillDiv = document.getElementById('fillDisplay');
  if (q.type === 'fill') {
    fillDiv.style.display = 'block';
    fillDiv.innerHTML = q.sentence.replace('___', '<span class="blank" id="blankSlot">___</span>');
    maxSlots = 1;
  } else {
    fillDiv.style.display = 'none';
    maxSlots = q.answer.length;
  }

  updateHUD();
  buildJars();
  buildWordBank();
}

function toggleHint() {
  sfxHint();
  hintOpen = !hintOpen;
  const hb = document.getElementById('hintBox');
  if (hintOpen) {
    document.getElementById('hintText').textContent = questions[currentIndex].hint;
    hb.classList.add('show');
  } else {
    hb.classList.remove('show');
  }
}

// ── JAR BUILDER ──────────────────────────────────────────────
function buildJars() {
  const wrap = document.getElementById('jarsWrap');
  wrap.innerHTML = '';
  for (let i = 0; i < maxSlots; i++) {
    const box  = document.createElement('div'); box.className  = 'jar-box';
    const num  = document.createElement('div'); num.className  = 'jar-num'; num.textContent = i + 1;
    const outer = document.createElement('div'); outer.className = 'jar-outer'; outer.id = 'jarOuter' + i;
    outer.onclick = () => removeJarWord(i);

    const svgWrap   = document.createElement('div'); svgWrap.className = 'jar-svg-wrap';
    const fill      = document.createElement('div'); fill.className = 'jar-fill'; fill.id = 'jarFill' + i;
    const fillInner = document.createElement('div'); fillInner.className = 'jar-fill-inner'; fillInner.id = 'jarFillInner' + i;
    const bubbles   = document.createElement('div'); bubbles.className  = 'jar-bubbles'; bubbles.id = 'jarBubbles' + i;
    bubbles.innerHTML = '<span></span><span></span><span></span>';
    fill.appendChild(fillInner); fill.appendChild(bubbles);

    const svg  = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','jar-outline'); svg.setAttribute('viewBox','0 0 76 110'); svg.setAttribute('fill','none');
    const body  = document.createElementNS('http://www.w3.org/2000/svg','rect');
    body.setAttribute('x','5'); body.setAttribute('y','18'); body.setAttribute('width','66'); body.setAttribute('height','80');
    body.setAttribute('rx','14'); body.setAttribute('stroke','#F5B8E0'); body.setAttribute('stroke-width','2'); body.setAttribute('fill','rgba(255,240,247,0.4)');
    const lid   = document.createElementNS('http://www.w3.org/2000/svg','rect');
    lid.setAttribute('x','12'); lid.setAttribute('y','8'); lid.setAttribute('width','52'); lid.setAttribute('height','16');
    lid.setAttribute('rx','6'); lid.setAttribute('stroke','#F5B8E0'); lid.setAttribute('stroke-width','2'); lid.setAttribute('fill','#FFDDF0');
    const shine = document.createElementNS('http://www.w3.org/2000/svg','ellipse');
    shine.setAttribute('cx','22'); shine.setAttribute('cy','38'); shine.setAttribute('rx','6'); shine.setAttribute('ry','14'); shine.setAttribute('fill','rgba(255,255,255,0.3)');
    svg.appendChild(body); svg.appendChild(lid); svg.appendChild(shine);

    svgWrap.appendChild(fill); svgWrap.appendChild(svg); outer.appendChild(svgWrap);

    const wordLbl = document.createElement('div'); wordLbl.className = 'jar-word'; wordLbl.id = 'jword' + i;
    box.appendChild(num); box.appendChild(outer); box.appendChild(wordLbl);
    wrap.appendChild(box);
  }
}

// ── WORD BANK ────────────────────────────────────────────────
function buildWordBank() {
  const bank = document.getElementById('wordBank');
  bank.innerHTML = '';
  const q = questions[currentIndex];
  let words = q.type === 'fill'
    ? [...q.options].sort(() => Math.random() - 0.5)
    : [...q.words, ...(q.decoys || [])].sort(() => Math.random() - 0.5);
  words.forEach((w, i) => {
    const pill = document.createElement('div');
    pill.className = `word-pill pill-${i % 10}`;
    pill.textContent = w; pill.id = 'pill_' + i;
    pill.onclick = () => selectWord(w, pill);
    bank.appendChild(pill);
  });
}

// ── INTERACTIONS ─────────────────────────────────────────────
function selectWord(word, el) {
  if (selectedWords.length >= maxSlots || el.classList.contains('used')) return;
  sfxPop();
  selectedWords.push({ word, el }); el.classList.add('used');
  const idx      = selectedWords.length - 1;
  const col      = JAR_COLORS[idx % JAR_COLORS.length];
  const fill     = document.getElementById('jarFill' + idx);
  const inner    = document.getElementById('jarFillInner' + idx);
  const bubbles  = document.getElementById('jarBubbles' + idx);
  const wordLbl  = document.getElementById('jword' + idx);
  if (fill)    { fill.style.height = '72%'; inner.style.background = `linear-gradient(to top,${col.bot},${col.top})`; bubbles.style.opacity = '1'; }
  if (wordLbl) wordLbl.textContent = word;
  const q = questions[currentIndex];
  if (q.type === 'fill') { const slot = document.getElementById('blankSlot'); if (slot) { slot.textContent = word; slot.classList.add('filled'); } }
}

function removeJarWord(idx) {
  if (selectedWords.length === 0 || idx !== selectedWords.length - 1) return;
  sfxRemove();
  const removed = selectedWords.pop();
  if (removed && removed.el) removed.el.classList.remove('used');
  const fill    = document.getElementById('jarFill' + idx);
  const bubbles = document.getElementById('jarBubbles' + idx);
  const wordLbl = document.getElementById('jword' + idx);
  if (fill)    { fill.style.height = '0%'; bubbles.style.opacity = '0'; }
  if (wordLbl) wordLbl.textContent = '';
  const q = questions[currentIndex];
  if (q.type === 'fill') { const slot = document.getElementById('blankSlot'); if (slot) { slot.textContent = '___'; slot.classList.remove('filled'); } }
}

function checkAnswer() {
  sfxClick();
  const q = questions[currentIndex];
  const fb = document.getElementById('feedback');
  const correct = q.type === 'fill'
    ? selectedWords.length === 1 && selectedWords[0].word === q.answer
    : JSON.stringify(selectedWords.map(s => s.word)) === JSON.stringify(q.answer);

  if (correct) {
    combo++;
    const bonus = Math.min(combo - 1, 3) * 5;
    const pts   = 10 + bonus;
    score += pts;
    const msgs  = ['🍬 Great job! +' + pts, '✅ Sweet! +' + pts, '🌸 Well done! +' + pts, '⭐ Awesome! +' + pts];
    fb.textContent = combo >= 3 ? `🎉 On a roll! x${combo} +${pts}` : msgs[Math.floor(Math.random() * msgs.length)];
    fb.className = 'feedback-strip fb-ok';
    correctCount++; flashJars(true); spawnSparkles();
    if (combo >= 2) { sfxCombo(); showComboPop(combo >= 3 ? `🎉 x${combo}!` : '⭐ Nice!'); }
    else sfxCorrect();
    document.getElementById('scoreDisplay').textContent = score;
    document.getElementById('hintBox').classList.remove('show'); hintOpen = false;
    setTimeout(() => { currentIndex++; updateHUD(); loadQuestion(); }, 1100);
  } else {
    combo = 0;
    const cfg = LEVEL_CONFIG[level];
    timer = Math.max(0, timer - cfg.penalty);
    document.getElementById('timeDisplay').textContent = timer;
    wrongCount++;
    fb.textContent = OOPS_MSGS[wrongCount % OOPS_MSGS.length] + ' (−' + cfg.penalty + 's)';
    fb.className = 'feedback-strip fb-no';
    flashJars(false); sfxWrong();
    if (!hintOpen) toggleHint();
  }
}

function skipQuestion() {
  sfxSkip();
  timer = Math.max(0, timer - 5);
  document.getElementById('timeDisplay').textContent = timer;
  combo = 0; currentIndex++; updateHUD();
  if (currentIndex >= questions.length) endGame(true); else loadQuestion();
}

function resetRound() {
  sfxClick();
  selectedWords.forEach(s => { if (s.el) s.el.classList.remove('used'); });
  selectedWords = []; buildJars();
  document.getElementById('feedback').textContent = '';
  document.getElementById('feedback').className   = 'feedback-strip';
  const q = questions[currentIndex];
  if (q.type === 'fill') { const slot = document.getElementById('blankSlot'); if (slot) { slot.textContent = '___'; slot.classList.remove('filled'); } }
}

// ── VISUALS ──────────────────────────────────────────────────
function flashJars(correct) {
  for (let i = 0; i < maxSlots; i++) {
    const o = document.getElementById('jarOuter' + i);
    if (!o) continue;
    o.classList.remove('pop-correct','pop-wrong'); void o.offsetWidth;
    o.classList.add(correct ? 'pop-correct' : 'pop-wrong');
  }
}

function spawnSparkles() {
  const emojis = ['✨','🍬','⭐','💖','🌸'];
  for (let i = 0; i < 5; i++) {
    const el = document.createElement('div'); el.className = 'sparkle';
    el.textContent = emojis[i % emojis.length];
    el.style.left = (30 + Math.random() * 40) + '%';
    el.style.top  = (20 + Math.random() * 60) + '%';
    el.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
    el.style.setProperty('--dy', (Math.random() * -80 - 20) + 'px');
    el.style.animationDelay = (i * 0.08) + 's';
    document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
}

function showComboPop(text) {
  const el = document.createElement('div'); el.className = 'combo-pop';
  el.textContent = text; document.body.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

// ── END GAME ────────────────────────────────────────────────
function endGame(win) {
  clearInterval(gameTimer);
  document.getElementById('game').style.display = 'none';
  const res = document.getElementById('results'); res.style.display = 'flex';
  const pct = Math.round((correctCount / questions.length) * 100);
  let emoji = '🌱', title = 'Good Start!', sub = 'You\'re just beginning — and that\'s totally okay! Keep going! 💪';
  if (pct >= 90) { emoji = '🏆'; title = 'Bubblegum Champion!'; sub = 'Wow, amazing! You got almost everything right! You\'re a natural! 🌟'; }
  else if (pct >= 70) { emoji = '🎉'; title = 'Great Progress!'; sub = 'You\'re doing really well! A little more practice and you\'ll be unstoppable! 🍬'; }
  else if (pct >= 50) { emoji = '🍬'; title = 'Keep It Up!'; sub = 'You\'re getting there! Every mistake helps you learn. Try again! 🌸'; }
  else if (pct >= 30) { emoji = '💛'; title = 'Nice Try!'; sub = 'Learning takes time — every attempt counts. Don\'t stop! 💪'; }
  if (!win && timer <= 0) { emoji = '⏰'; title = 'Time\'s Up!'; sub = 'The clock ran out this time — but you practiced English today, and that matters! 🌈'; }
  document.getElementById('resultEmoji').textContent  = emoji;
  document.getElementById('resultTitle').textContent  = title;
  document.getElementById('resultSub').textContent    = sub;
  document.getElementById('finalScore').textContent   = score;
  document.getElementById('finalCorrect').textContent = correctCount;
  document.getElementById('finalWrong').textContent   = wrongCount;
  document.getElementById('finalTime').textContent    = timer + 's';
  setTimeout(() => { pct >= 70 || win ? sfxEndWin() : sfxEndLose(); }, 200);
}

// ── SPLASH INIT ──────────────────────────────────────────────
setTimeout(() => {
  const s = document.getElementById('splash');
  s.classList.add('fade-out');
  setTimeout(() => {
    s.style.display = 'none';
    startMusic();          // auto-start BGM after splash
  }, 600);
}, 2800);