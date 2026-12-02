const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const test = require('node:test')

const { Chess } = require('../app/src/main/assets/chess.js')
const ChessAI = require('../app/src/main/assets/ai.js')

test('exposes the AI factory to browser scripts', () => {
  const context = vm.createContext({ Promise, setTimeout, Date, Math })
  const source = fs.readFileSync(
    require.resolve('../app/src/main/assets/ai.js'),
    'utf8',
  )

  vm.runInContext(source, context)

  assert.equal(typeof context.ChessAI, 'function')
})

test('finds a mate in one and restores the original position', async () => {
  const game = new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1')
  const initialFen = game.fen()
  const ai = ChessAI(game)

  const move = await ai.best(1, 1000, 0)

  assert.ok(move)
  assert.ok(move.san.endsWith('#'))
  assert.ok(game.move(move))
  assert.equal(game.in_checkmate(), true)
  game.undo()
  assert.equal(game.fen(), initialFen)
})

test('yields to the event loop during search and preserves the board', async () => {
  const game = new Chess()
  const initialFen = game.fen()
  const ai = ChessAI(game)
  let timerRan = false
  const timer = new Promise(resolve => {
    setTimeout(() => {
      timerRan = true
      resolve()
    }, 0)
  })

  const move = await ai.best(6, 250, 0)
  await timer

  assert.ok(move)
  assert.equal(timerRan, true)
  assert.equal(game.fen(), initialFen)
})

test('does not search positions drawn by the 50-move rule or repetition', async () => {
  const fiftyMoveGame = new Chess(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 100 51',
  )
  const repetitionGame = new Chess()
  for (let i = 0; i < 2; i++) {
    repetitionGame.move('Nf3')
    repetitionGame.move('Nf6')
    repetitionGame.move('Ng1')
    repetitionGame.move('Ng8')
  }

  assert.ok(fiftyMoveGame.moves().length > 0)
  assert.ok(repetitionGame.in_threefold_repetition())
  assert.equal(await ChessAI(fiftyMoveGame).best(2, 100, 0), null)
  assert.equal(await ChessAI(repetitionGame).best(2, 100, 0), null)
})
