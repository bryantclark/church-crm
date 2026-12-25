import { expect, test, vi } from 'vitest'

vi.hoisted(() => {
  process.env.CHURCHES = 'one'
})
const { caller, signIn } = await import('./helpers.ts')

test('a server for one church takes no second', async () => {
  const { token } = await signIn('first@example.com')
  const call = caller(token)
  // The first one works unless another test already made a church here.
  await call('createChurch', { name: 'First', pastor: 'Pat' }).catch(() => null)
  expect(await call('canCreateChurch', undefined)).toBe(false)
  await expect(call('createChurch', { name: 'Second', pastor: 'Pat' })).rejects.toThrow(
    '400: {"error":"This server already has its church. Ask the pastor to add you."}',
  )
})
