// Port of PR7 public/mobile.js startExtra, queueComputerGuess and guessNumber.
const COMPUTER_DELAY = 850;
const BLAST_DELAY = 1050;

function startRound(random = Math.random) {
  return {
    low: 1,
    high: 100,
    secret: 2 + Math.floor(random() * 98),
    computer: random() < 0.5,
    last: '',
    score: null
  };
}

function computerGuess(round, random = Math.random) {
  return round.low + 1 + Math.floor(random() * (round.high - round.low - 1));
}

function guess(round, number) {
  if (round.score !== null || !Number.isInteger(number) ||
      number <= round.low || number >= round.high) return false;

  round.last = (round.computer ? '电脑' : '你') + ' 猜了 ' + number;
  if (number === round.secret) {
    round.score = round.computer ? 100 : 0;
  } else {
    if (number < round.secret) round.low = number;
    else round.high = number;
    round.computer = !round.computer;
  }
  return true;
}

module.exports = { startRound, computerGuess, guess, COMPUTER_DELAY, BLAST_DELAY };
