import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { createBlotServer } from './blot-server.mjs'

async function fixture(t) {
  const server = createBlotServer({ botDelay: 3 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = 'http://127.0.0.1:' + server.address().port
  return async function request(path, { token, body } = {}) {
    const response = await fetch(origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body !== undefined && { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    return { status: response.status, data: await response.json() }
  }
}

test('a private room admits four seats, authenticates rejoin and transfers hosting', async t => {
  const request = await fixture(t)
  const { data: host } = await request('/api/rooms', { body: { name: 'Արամ' } })
  const path = '/api/rooms/' + host.code
  const clients = [host]
  for (const name of ['Գայանե', 'Արթուր', 'Նունե']) {
    const { data } = await request(path + '/join', { body: { name } })
    clients.push(data)
  }
  assert.deepEqual(clients.map(client => client.seat), [0, 1, 2, 3])
  assert.equal((await request(path + '/join', { body: { name: 'Մարի' } })).status, 409)
  assert.equal((await request(path)).status, 401)
  assert.equal((await request(path, { token: 'A'.repeat(32) })).status, 401)
  assert.equal((await request(path + '/start', { token: clients[2].token, body: {} })).status, 403)
  assert.equal((await request(path + '/leave', { token: host.token, body: {} })).status, 200)
  assert.equal((await request(path, { token: host.token })).status, 401)
  const { data: afterLeave } = await request(path, { token: clients[1].token })
  assert.equal(afterLeave.hostSeat, 1)
  assert.equal(afterLeave.players.length, 3)
  assert.ok(afterLeave.inviteUrl.endsWith('?room=' + host.code))
})

test('two clients finish a deal with bots, private hands and revision checks', async t => {
  const request = await fixture(t)
  const { data: host } = await request('/api/rooms', { body: { name: 'Գոռ' } })
  const path = '/api/rooms/' + host.code
  const { data: guest } = await request(path + '/join', { body: { name: 'Անի' } })
  const clients = [host, guest]
  const { data: started } = await request(path + '/start', { token: host.token, body: { target: 0 } })
  const { data: secondView } = await request(path, { token: guest.token })
  assert.equal(started.status, 'playing')
  assert.ok(started.matchId)
  assert.equal(secondView.matchId, started.matchId)
  assert.equal(started.players.filter(player => player.bot).length, 2)
  assert.equal(started.game.hand.length, 8)
  assert.equal(secondView.game.hand.length, 8)
  assert.deepEqual(started.game.hand.filter(card => secondView.game.hand.some(other =>
    (other.id ?? other) === (card.id ?? card))), [])
  for (const view of [started, secondView]) {
    assert.ok(!Object.hasOwn(view.game, 'hands'))
    assert.ok(!Object.hasOwn(view.game, 'core'))
    assert.ok(view.players.every(player => !Object.hasOwn(player, 'token')))
  }
  assert.equal((await request(path + '/action', {
    token: host.token, body: { action: { type: 'pass' }, revision: started.revision - 1 }
  })).status, 409)
  assert.equal((await request(path + '/join', { body: { name: 'Արտակ' } })).status, 409)
  let bidMade = false
  let playedCards = 0
  for (let turn = 0; turn < 400; turn++) {
    const { data: view } = await request(path, { token: host.token })
    if (view.status === 'finished') {
      assert.equal(playedCards, 16)
      assert.equal(view.game.phase, 'finished')
      const { data: rematch } = await request(path + '/start', { token: host.token, body: { target: 0 } })
      assert.equal(rematch.status, 'playing')
      assert.notEqual(rematch.matchId, view.matchId)
      return
    }
    const client = clients[view.game.turn]
    if (!client) {
      await wait(5)
      continue
    }
    const { data: ownView } = await request(path, { token: client.token })
    const legal = ownView.game.legalActions
    let action
    if (ownView.game.phase === 'bidding') {
      if (!bidMade) action = legal.find(choice => choice.type === 'bid')
      if (action) bidMade = true
      else action = legal.find(choice => choice.type === 'pass') || legal[0]
    } else {
      action = legal.find(choice => choice.type === 'play') || legal[0]
      if (action?.type === 'play') playedCards++
    }
    assert.ok(action, 'the human player has a legal turn')
    const result = await request(path + '/action', {
      token: client.token, body: { action, revision: ownView.revision }
    })
    assert.equal(result.status, 200, JSON.stringify(result.data))
  }
  assert.fail('the two clients did not finish the deal')
})
