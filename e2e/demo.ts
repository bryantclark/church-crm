import { fillChurch, makeWorld } from './world.ts'

/** Runs the whole app with a made-up church, for looking around. Everything is reset each time. */
const world = await makeWorld(Number(process.env['PORT'] ?? 3000), true)
await fillChurch(world)
console.info(
  `Open ${world.url} and sign in as samuel@example.com (pastor), janet, walt, tyler or marcy. Codes appear here.`,
)
