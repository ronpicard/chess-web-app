import { chooseBotMove, type BotRequest } from './bots'
import { replay } from './game'

self.onmessage = (event: MessageEvent<BotRequest>) => {
  const { kind, depth, moves } = event.data
  self.postMessage(chooseBotMove(replay({ moves }), kind, depth))
}
