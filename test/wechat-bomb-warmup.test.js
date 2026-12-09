const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const root = path.join(__dirname, '../wechat/bomb-warmup');
const rules = require(path.join(root, 'rules.js'));

test('ported rules match the PR7 browser implementation in 300 seeded rounds', () => {
  const web = fs.readFileSync(path.join(__dirname, '../public/mobile.js'), 'utf8');
  const bombStart = web.match(/else if\(game==='bomb'\)\{\n extra.low=[\s\S]+?\n\}/)[0].replace('else ', '');
  const guesses = web.slice(web.indexOf('function queueComputerGuess'), web.indexOf('function showBlast'));
  for (let seed = 1; seed <= 300; seed++) {
    let current = seed;
    const random = () => ((current = (1664525 * current + 1013904223) >>> 0) / 2 ** 32);
    const webMath = Object.create(Math);
    webMath.random = random;
    const webState = {
      Math: webMath, game: 'bomb', stage: 'playing', extra: {}, arena() {},
      setTimeout(callback, delay) {
        assert.equal(delay, rules.COMPUTER_DELAY);
        webState.computerMove = callback;
      },
      showBlast(_, score) { webState.score = score; }
    };
    vm.createContext(webState);
    vm.runInContext(bombStart + '\n' + guesses, webState);
    current = seed;
    const round = rules.startRound(random);
    const fields = ['low', 'high', 'secret', 'computer', 'last'];
    for (const field of fields) assert.equal(round[field], webState.extra[field]);
    while (round.score === null) {
      if (round.computer) {
        const saved = current;
        const move = rules.computerGuess(round, random);
        current = saved;
        webState.computerMove();
        assert.equal(rules.guess(round, move), true);
      } else {
        const move = Math.floor((round.low + round.high) / 2);
        vm.runInContext('guessNumber(' + move + ')', webState);
        assert.equal(rules.guess(round, move), true);
      }
      for (const field of fields) assert.equal(round[field], webState.extra[field]);
      assert.equal(round.score, webState.score ?? null);
    }
    assert.equal(rules.guess(round, round.secret), false);
  }
});

test('only interior integer guesses can change a round, including one remaining value', () => {
  const round = { low: 41, high: 43, secret: 42, computer: false, last: '', score: null };
  const before = { ...round };
  for (const invalid of [41, 43, 41.5, '42', NaN]) assert.equal(rules.guess(round, invalid), false);
  assert.deepEqual(round, before);
  assert.equal(rules.computerGuess(round, () => .99), 42);
  assert.equal(rules.guess(round, 42), true);
  assert.equal(round.score, 0);
});

test('entry runs homepage, touch, full loss and win, replay, mute and lifecycle at 320/393px', () => {
  for (const width of [320, 393]) {
    const labels = new Map();
    const cues = [];
    const handlers = {};
    const store = new Map();
    const queue = new Map();
    let clock = 0;
    let sequence = 0;
    const draws = {
      setTransform() {}, fillRect() { labels.clear(); },
      createLinearGradient() { return { addColorStop() {} }; },
      fillText(value, x, y) {
        assert.ok(x >= 0 && x <= width && y >= 0 && y <= 568, value);
        labels.set(value, [x, y]);
      },
      beginPath() {}, moveTo() {}, arcTo() {}, closePath() {}, fill() {}, stroke() {},
      arc() {}, drawImage() {}
    };
    const wx = {
      createCanvas: () => ({ getContext: () => draws }),
      createImage: () => ({
        width: 720, height: 240,
        set src(file) { assert.ok(fs.existsSync(path.join(root, file))); this.onload(); }
      }),
      getWindowInfo: () => ({ windowWidth: width, windowHeight: 568, pixelRatio: 2, safeArea: { bottom: 548 } }),
      getMenuButtonBoundingClientRect: () => ({ bottom: 54 }),
      getStorageSync: key => store.get(key),
      setStorageSync: (key, value) => store.set(key, value),
      createInnerAudioContext: () => ({
        stop() {}, onError() {},
        play() { assert.ok(fs.existsSync(path.join(root, this.src))); cues.push(this.src); }
      })
    };
    for (const event of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'WindowResize', 'Hide', 'Show']) {
      wx['on' + event] = callback => { handlers[event] = callback; };
    }
    const math = Object.create(Math);
    const random = [49 / 98, .8, 0, 0, 0];
    math.random = () => {
      assert.ok(random.length);
      return random.shift();
    };
    function tick(ms) {
      clock += ms;
      for (const [id, event] of queue) {
        if (event.at <= clock) {
          queue.delete(id);
          event.action();
        }
      }
    }
    const context = vm.createContext({
      wx, Math: math, Date: { now: () => clock },
      require: filename => {
        assert.equal(filename, './rules.js');
        const sandbox = { Math: math, module: { exports: {} } };
        vm.runInNewContext(fs.readFileSync(path.join(root, filename), 'utf8'), sandbox);
        return sandbox.module.exports;
      },
      setTimeout(action, delay) { queue.set(++sequence, { action, at: clock + delay }); return sequence; },
      clearTimeout: id => queue.delete(id)
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'game.js'), 'utf8'), context);
    function fire(event, [x, y]) {
      handlers[event]({ changedTouches: [{ identifier: 1, clientX: x, clientY: y }] });
    }
    function tap(label) {
      const point = labels.get(label);
      assert.ok(point, label);
      fire('TouchStart', point);
      fire('TouchEnd', point);
    }
    assert.ok(labels.has('大爆炸'));
    tap('开始挑战');
    assert.ok(labels.has('轮到你了'));
    tap('+');
    assert.ok(labels.has('51'));
    tap('−');
    const [, pickedY] = labels.get('50');
    const sliderY = pickedY - 45;
    fire('TouchStart', [44, sliderY]);
    fire('TouchMove', [width - 44, sliderY]);
    fire('TouchEnd', [width - 44, sliderY]);
    assert.ok(labels.has('99'));
    fire('TouchStart', [44 + (width - 88) * 49 / 97, sliderY]);
    fire('TouchEnd', [width / 2, sliderY]);
    assert.ok(labels.has('51'));
    tap('确认猜测');
    assert.ok(labels.has('你引爆了炸弹！'));
    tick(1049);
    assert.ok(!labels.has('再玩一次'));
    tick(1);
    assert.ok(labels.has('0 分  ·  炸弹数字 51'));
    tap('音效开');
    tap('再玩一次');
    assert.ok(labels.has('电脑正在猜…'));
    tick(300);
    handlers.Hide();
    tick(20000);
    handlers.Show();
    tick(549);
    assert.ok(labels.has('电脑正在猜…'));
    tick(1);
    assert.ok(labels.has('电脑引爆了炸弹！'));
    tick(1050);
    assert.ok(labels.has('100 分  ·  炸弹数字 2'));
    tap('返回首页');
    assert.ok(labels.has('开始挑战'));
    assert.deepEqual(cues, ['assets/start.wav', 'assets/blast.wav', 'assets/finish.wav']);
    assert.equal(store.get('party-clash-sound'), 'off');
  }
});
