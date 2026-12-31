# AI Chess

Play chess in your browser against ten opponents, from a random mover to full-strength Stockfish, then find out where the game turned.

**[Play it](https://ronpicard.github.io/chess-web-app/)**

## Features

- Ten levels in order of strength: Random, Greedy, two Minimax bots and six settings of Stockfish 19.
- Drag, tap or use the keyboard. Legal moves are marked, and promotion asks which piece you want.
- An evaluation bar, and hints that point to the piece first and the move second.
- Undo at any time, even while the opponent is thinking. Flip the board, or step back through the game.
- Game review: accuracy for both sides, a graph, marked slips with the better move, and a button to try again from there.
- The board fits the screen on phones and desktops, upright or sideways.
- Your game and settings are kept in your browser. Nothing is sent to a server.

## Run it

Needs Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

## Check it

```bash
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm test` covers the rules (castling, en passant, promotion, check, stalemate and each kind of draw), the bots, and the Stockfish file the site ships. The browser tests play real games against the build and check the layout at ten screen sizes.

To check that each level beats the one below it, play them against each other. This takes several minutes, and results vary a little between runs:

```bash
LADDER=1-9 npx vitest run tests/ladder --reporter verbose
```

## How it works

| Part | File |
| --- | --- |
| Rules, results and what the board shows | [src/lib/game.ts](src/lib/game.ts), on top of chess.js |
| Random, Greedy and Minimax with alpha-beta pruning | [src/lib/bots.ts](src/lib/bots.ts) |
| Talking to Stockfish | [src/lib/engine.ts](src/lib/engine.ts) |
| The levels | [src/lib/levels.ts](src/lib/levels.ts) |
| Game review | [src/lib/review.ts](src/lib/review.ts) |
| Turns, undo, hints and analysis | [src/useChessGame.ts](src/useChessGame.ts) |

Stockfish and the bots run in Web Workers, so the page stays responsive while they think. One Stockfish worker serves the opponent, the evaluation bar, hints and reviews. The site uses the lite build, a 1.8 MB download, instead of the full 99 MB one. It is weaker than the full build but still far stronger than any person.

Ratings are the targets given to Stockfish. In a browser, on a phone, with short thinking times, treat them as rough. Repetition and the fifty-move rule end the game on their own, without a claim.

## Publish

`npm run deploy` builds the site and pushes it to the `gh-pages` branch, which GitHub Pages serves.

## Credits and license

[GPL v3](LICENSE).

- [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) by Nathan Rugg and Chess.com, based on [Stockfish](https://github.com/official-stockfish/Stockfish), with a network by Chris Bao. GPL v3. See [public/engine](public/engine).
- Chess pieces by Colin M.L. Burnett, from the [Lichess](https://github.com/lichess-org/lila) copy. GPL v2 or later.
- [chess.js](https://github.com/jhlywa/chess.js) by Jeff Hlywa. BSD 2-Clause.
- [Alegreya and Alegreya Sans](https://github.com/huertatipografica) by Juan Pablo del Peral. SIL Open Font License.
- The winning-chance and accuracy formulas are from [Lichess](https://lichess.org/page/accuracy).
