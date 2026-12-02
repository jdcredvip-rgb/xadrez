(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory
  } else {
    root.ChessAI = factory
  }
})(this, function createChessAI(game) {
  var VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  var MATE = 30000
  var TIMEOUT = {}
  var deadline = 0
  var nodes = 0

  function checkpoint() {
    nodes++
    if (Date.now() >= deadline) {
      return Promise.reject(TIMEOUT)
    }
    if ((nodes & 127) !== 0) {
      return Promise.resolve()
    }
    return new Promise(function(resolve) {
      setTimeout(resolve, 0)
    }).then(function() {
      if (Date.now() >= deadline) {
        throw TIMEOUT
      }
    })
  }

  function isDrawByRule() {
    var halfMoves = parseInt(game.fen().split(' ')[4], 10)
    return (
      halfMoves >= 100 ||
      game.insufficient_material() ||
      game.in_threefold_repetition()
    )
  }

  function evaluate() {
    var board = game.board()
    var score = 0

    for (var row = 0; row < 8; row++) {
      for (var column = 0; column < 8; column++) {
        var piece = board[row][column]
        if (!piece) continue

        var value = VALUES[piece.type]
        var center =
          7 -
          Math.abs(2 * column - 7) / 2 -
          Math.abs(2 * row - 7) / 2
        var relativeRank = piece.color === 'w' ? 7 - row : row

        if (piece.type === 'n' || piece.type === 'b') {
          value += center * 5
        } else if (piece.type === 'p') {
          value += relativeRank * 7
          if (column > 2 && column < 5) value += relativeRank * 3
        } else if (piece.type === 'k') {
          value += (relativeRank === 0 ? 18 : -10)
          if (column === 6 || column === 2) value += 10
        } else if (piece.type === 'q') {
          value += center
        } else if (piece.type === 'r' && relativeRank === 6) {
          value += 15
        }

        score += piece.color === 'w' ? value : -value
      }
    }

    return game.turn() === 'w' ? score : -score
  }

  function order(moves) {
    moves.forEach(function(move) {
      move.order =
        (move.captured
          ? 1000 + 10 * VALUES[move.captured] - VALUES[move.piece]
          : 0) + (move.promotion ? 800 : 0)
    })
    moves.sort(function(left, right) {
      return right.order - left.order
    })
    return moves
  }

  function makeMove(move) {
    return game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion
    })
  }

  function quiescence(alpha, beta, ply) {
    return checkpoint().then(function() {
      var inCheck = game.in_check()
      var moves = game.moves({ verbose: true })

      if (!moves.length) {
        return inCheck ? -MATE + ply : 0
      }
      if (isDrawByRule()) {
        return 0
      }

      if (!inCheck) {
        var standPat = evaluate()
        if (standPat >= beta) return beta
        if (standPat > alpha) alpha = standPat

        moves = moves.filter(function(move) {
          return move.captured || move.promotion
        })
        if (!moves.length) return alpha
      }

      order(moves)
      return searchQuiescenceMoves(moves, 0, alpha, beta, ply)
    })
  }

  function searchQuiescenceMoves(moves, index, alpha, beta, ply) {
    if (index >= moves.length) {
      return Promise.resolve(alpha)
    }

    var played = makeMove(moves[index])
    if (!played) {
      return searchQuiescenceMoves(moves, index + 1, alpha, beta, ply)
    }

    return quiescence(-beta, -alpha, ply + 1).then(
      function(score) {
        game.undo()
        score = -score
        if (score >= beta) return beta
        if (score > alpha) alpha = score
        return searchQuiescenceMoves(moves, index + 1, alpha, beta, ply)
      },
      function(error) {
        game.undo()
        throw error
      }
    )
  }

  function alphaBeta(depth, alpha, beta, ply) {
    return checkpoint().then(function() {
      if (depth <= 0) {
        return quiescence(alpha, beta, ply)
      }

      var moves = game.moves({ verbose: true })
      if (!moves.length) {
        return game.in_check() ? -MATE + ply : 0
      }
      if (isDrawByRule()) {
        return 0
      }

      order(moves)
      return searchMoves(moves, 0, depth, alpha, beta, ply)
    })
  }

  function searchMoves(moves, index, depth, alpha, beta, ply) {
    if (index >= moves.length) {
      return Promise.resolve(alpha)
    }

    var played = makeMove(moves[index])
    if (!played) {
      return searchMoves(moves, index + 1, depth, alpha, beta, ply)
    }

    return alphaBeta(depth - 1, -beta, -alpha, ply + 1).then(
      function(score) {
        game.undo()
        score = -score
        if (score >= beta) return beta
        if (score > alpha) alpha = score
        return searchMoves(moves, index + 1, depth, alpha, beta, ply)
      },
      function(error) {
        game.undo()
        throw error
      }
    )
  }

  function searchRoot(moves, depth, index, alpha, noise) {
    if (index >= moves.length) {
      return Promise.resolve({ alpha: alpha, move: null })
    }

    var played = makeMove(moves[index])
    if (!played) {
      return searchRoot(moves, depth, index + 1, alpha, noise)
    }

    return alphaBeta(depth - 1, -MATE, -alpha, 1).then(
      function(score) {
        game.undo()
        score = -score + (noise ? Math.random() * noise : 0)
        moves[index].score = score
        var bestMove = score > alpha ? moves[index] : null
        var bestScore = Math.max(alpha, score)

        if (bestScore > MATE - 1000) {
          return { alpha: bestScore, move: bestMove }
        }

        return searchRoot(moves, depth, index + 1, bestScore, noise).then(
          function(result) {
            return {
              alpha: result.alpha,
              move: result.move || bestMove
            }
          }
        )
      },
      function(error) {
        game.undo()
        throw error
      }
    )
  }

  function best(maxDepth, timeLimit, noise) {
    var moves = order(game.moves({ verbose: true }))
    if (!moves.length || isDrawByRule()) return Promise.resolve(null)

    var bestMove = moves[0]
    var depth = 1
    deadline = Date.now() + timeLimit
    nodes = 0

    function searchNextDepth() {
      if (depth > maxDepth) return Promise.resolve(bestMove)

      return searchRoot(moves, depth, 0, -MATE, noise).then(
        function(result) {
          if (result.move) bestMove = result.move
          moves.sort(function(left, right) {
            return (right.score || 0) - (left.score || 0)
          })
          if (result.alpha > MATE - 1000) {
            return bestMove
          }
          depth++
          return searchNextDepth()
        },
        function(error) {
          if (error === TIMEOUT) return bestMove
          throw error
        }
      )
    }

    return searchNextDepth()
  }

  return { best: best }
})
