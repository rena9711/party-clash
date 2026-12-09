const { startRound, computerGuess, guess, COMPUTER_DELAY, BLAST_DELAY } = require('./rules.js');

const canvas = wx.createCanvas();
const ctx = canvas.getContext('2d');
const logo = wx.createImage();
const soundKey = 'party-clash-sound';
let soundEnabled = wx.getStorageSync(soundKey) !== 'off';
let audio;
let logoReady = false;
let screen = 'home';
let round;
let picked;
let slider;
let tracking;
let buttons;
let timer;
let pending;
let hidden = false;

function sound(cue) {
  if (!soundEnabled || hidden) return;
  try {
    if (!audio) {
      audio = wx.createInnerAudioContext();
      audio.onError(() => {});
    }
    audio.stop();
    audio.src = 'assets/' + cue + '.wav';
    audio.play();
  } catch (_) {
    // A missing or interrupted audio service does not stop the game.
  }
}

function schedule(action, delay) {
  cancel();
  pending = { action, remaining: delay };
  resume();
}

function cancel() {
  clearTimeout(timer);
  pending = null;
}

function resume() {
  if (hidden || !pending) return;
  pending.startedAt = Date.now();
  timer = setTimeout(() => {
    const action = pending.action;
    pending = null;
    action();
  }, pending.remaining);
}

function start() {
  round = startRound();
  sound('start');
  nextTurn();
}

function nextTurn() {
  screen = 'play';
  picked = Math.floor((round.low + round.high) / 2);
  draw();
  if (round.computer) {
    schedule(() => submit(computerGuess(round)), COMPUTER_DELAY);
  }
}

function submit(number) {
  if (screen !== 'play' || !guess(round, number)) return;
  if (round.score === null) {
    nextTurn();
    return;
  }
  screen = 'blast';
  sound('blast');
  draw();
  schedule(() => {
    screen = 'result';
    sound('finish');
    draw();
  }, BLAST_DELAY);
}

function home() {
  cancel();
  screen = 'home';
  draw();
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  wx.setStorageSync(soundKey, soundEnabled ? 'on' : 'off');
  if (!soundEnabled && audio) audio.stop();
  draw();
}

function rounded(x, y, width, height, radius, color, border) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.stroke();
  }
}

function label(content, x, y, size, color = '#f8ecff', weight = 400) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = weight + ' ' + size + 'px sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(content, x, y);
}

function button(content, x, y, w, h, action, primary = false) {
  rounded(x, y, w, h, 13, primary ? '#f472ba' : '#2d2046', primary ? null : '#664481');
  label(content, x + w / 2, y + h / 2, 15, primary ? '#230d2b' : '#f8ecff', 700);
  buttons.push({ x, y, w, h, action });
}

function circle(x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function draw() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  const { windowWidth: w, windowHeight: h, pixelRatio } = info;
  const dpr = Math.min(2, pixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buttons = [];
  slider = null;

  const left = Math.max(0, info.safeArea?.left || 0);
  const right = Math.min(w, info.safeArea?.right || w);
  const capsule = wx.getMenuButtonBoundingClientRect?.();
  const top = Math.max(info.safeArea?.top || 0, capsule?.bottom || 0) + 8;
  const bottom = Math.min(h, info.safeArea?.bottom || h);
  const x = left + 16;
  const width = right - left - 32;
  const mid = x + width / 2;
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#21112e');
  gradient.addColorStop(1, '#100e21');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  if (logoReady) {
    const logoWidth = Math.min(170, width - 96);
    ctx.drawImage(logo, x, top + 2, logoWidth, logoWidth * logo.height / logo.width);
  } else {
    label('PARTY CLASH', x + 65, top + 20, 16, '#ffa2da', 700);
  }
  button(soundEnabled ? '音效开' : '音效关', x + width - 76, top, 76, 44, toggleSound);
  const cardHeight = screen === 'play' && !round.computer ? 326 : 280;
  const contentTop = top + 51;
  const y = contentTop + Math.max(0, (bottom - contentTop - cardHeight) / 2);
  rounded(x, y, width, cardHeight, 20, '#221932', '#614375');

  if (screen === 'home' || screen === 'result') {
    const result = screen === 'result';
    label(result ? (round.score ? '安全过关' : '引爆炸弹') : '大爆炸', mid, y + 62, 35, '#ffe6fa', 700);
    label(result ? round.score + ' 分  ·  炸弹数字 ' + round.secret : '单人热身 · 与电脑轮流猜数',
      mid, y + 114, 16, '#e3c9ee');
    if (!result) label('猜中炸弹数字就输', mid, y + 147, 15, '#e3c9ee');
    button(result ? '再玩一次' : '开始挑战', x + 20, y + 176, width - 40, 49, start, true);
    if (result) button('返回首页', x + 20, y + 231, width - 40, 44, home);
    return;
  }

  if (screen === 'blast') {
    circle(mid, y + 90, 40, '#522147');
    circle(mid, y + 90, 30, '#792d58');
    label('💥', mid, y + 90, 44);
    label(round.score ? '电脑引爆了炸弹！' : '你引爆了炸弹！', mid, y + 159, 21, '#ffacd9', 700);
    label(round.last, mid, y + 198, 15, '#e3c9ee');
    return;
  }

  label('大爆炸 · 单人热身', mid, y + 29, 16, '#ffabd9', 700);
  label(round.low + ' — ' + round.high, mid, y + 77, 38, '#f8ecff', 700);
  label(round.last || '猜两个边界之间的整数', mid, y + 117, 15, '#e3c9ee');
  label(round.computer ? '电脑正在猜…' : '轮到你了', mid, y + 147, 17, '#ffabd9', 700);
  if (round.computer) {
    button('返回首页', x + 20, y + 219, width - 40, 44, home);
    return;
  }

  slider = { x: x + 28, y: y + 190, w: width - 56 };
  const fraction = (picked - round.low - 1) / Math.max(1, round.high - round.low - 2);
  rounded(slider.x, slider.y - 4, slider.w, 8, 4, '#6d5086');
  circle(slider.x + slider.w * fraction, slider.y, 11, '#ff90cb');
  button('−', x + 24, y + 213, 44, 44, () => change(-1));
  label(String(picked), mid, y + 235, 25, '#ffe6fa', 700);
  button('+', x + width - 68, y + 213, 44, 44, () => change(1));
  button('确认猜测', x + 20, y + 266, width - 40, 47, () => submit(picked), true);
}

function change(delta) {
  picked = Math.max(round.low + 1, Math.min(round.high - 1, picked + delta));
  draw();
}

function slide(x) {
  const fraction = Math.min(1, Math.max(0, (x - slider.x) / slider.w));
  picked = round.low + 1 + Math.round(fraction * (round.high - round.low - 2));
  draw();
}

function contains(button, x, y) {
  return x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h;
}

wx.onTouchStart(({ changedTouches }) => {
  if (hidden || tracking || changedTouches.length !== 1) return;
  const { identifier, clientX: x, clientY: y } = changedTouches[0];
  if (slider && Math.abs(y - slider.y) <= 21 && x >= slider.x - 14 && x <= slider.x + slider.w + 14) {
    tracking = { identifier, dragging: true };
    slide(x);
  } else {
    const button = buttons.find(item => contains(item, x, y));
    if (button) tracking = { identifier, button };
  }
});
wx.onTouchMove(({ changedTouches }) => {
  if (!tracking) return;
  const touch = changedTouches.find(item => item.identifier === tracking.identifier);
  if (touch && slider && tracking.dragging) slide(touch.clientX);
});
wx.onTouchEnd(({ changedTouches }) => {
  if (!tracking) return;
  const touch = changedTouches.find(item => item.identifier === tracking.identifier);
  if (!touch) return;
  const { button } = tracking;
  tracking = null;
  if (button && buttons.includes(button) && contains(button, touch.clientX, touch.clientY)) {
    button.action();
  }
});
wx.onTouchCancel(() => { tracking = null; });
wx.onWindowResize?.(() => {
  tracking = null;
  draw();
});
wx.onHide(() => {
  hidden = true;
  tracking = null;
  if (pending) {
    clearTimeout(timer);
    pending.remaining = Math.max(0, pending.remaining - (Date.now() - pending.startedAt));
  }
  if (audio) audio.stop();
});
wx.onShow(() => {
  if (hidden) {
    hidden = false;
    resume();
  }
  draw();
});

logo.onload = () => {
  logoReady = true;
  draw();
};
logo.src = 'assets/party-clash-neon-logo.png';
draw();
