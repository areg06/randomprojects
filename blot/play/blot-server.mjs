import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyAction, botAction, createGame, viewFor } from './blot-engine.mjs'

const publicDir = path.dirname(fileURLToPath(import.meta.url))
const schoolDir = path.resolve(publicDir, '../dist')
const publicFiles = new Set([
  'index.html', 'app.css', 'app.mjs', 'blot-table.css', 'blot-table.mjs', 'blot-engine.mjs', 'favicon.svg'
])
export { publicFiles as clientFiles }
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const botNames = ['Արամ', 'Անի', 'Նարեկ', 'Մարի']
const disconnectDelay = 90_000
const roomLifetime = 12 * 60 * 60 * 1000

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': mime['.json'], 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4096) throw new HttpError(413, 'Ուղարկված տվյալները չափազանց մեծ են։')
    chunks.push(chunk)
  }
  if (!size) return {}
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new HttpError(415, 'Տվյալներն ուղարկեք JSON ձևաչափով։')
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch { /* Return a localized validation error below. */ }
  throw new HttpError(400, 'Չհաջողվեց կարդալ տվյալները։')
}

function newPlayer(name) {
  if (typeof name !== 'string') throw new HttpError(400, 'Մուտքագրեք ձեր անունը։')
  // Strip invisible directional controls as player names appear beside bids and cards.
  const cleanName = name.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim()
  if (!cleanName || [...cleanName].length > 32) {
    throw new HttpError(400, 'Անունը պետք է պարունակի 1–32 նիշ։')
  }
  return { name: cleanName, token: randomBytes(24).toString('base64url'), lastSeen: Date.now() }
}

function statusOf(room) {
  if (!room.game) return 'lobby'
  return room.game.phase === 'finished' ? 'finished' : 'playing'
}

function inviteUrl(req, code) {
  const remote = req.socket.remoteAddress
  const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
  const url = new URL('/', 'http://' + (req.headers.host || 'localhost'))
  const loopbackName = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  // A local host's friends need the LAN address. Public clients use the page's own origin.
  if (!loopbackName || !isLocal) return '/play/?room=' + code
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, entries]) =>
    (entries || []).filter(item => item.family === 'IPv4' && !item.internal)
      .map(item => ({ name, address: item.address })))
  const local = candidates.find(item => /^(en0|eth0|wlan0|wi-fi)$/i.test(item.name))
    || candidates.find(item => !/^(utun|tun|docker|veth|bridge|vmnet|tailscale)/i.test(item.name))
    || candidates[0]
  if (local) url.hostname = local.address
  url.pathname = '/play/'
  url.searchParams.set('room', code)
  return url.href
}

function snapshot(req, room, seat) {
  const players = []
  for (let index = 0; index < 4; index++) {
    const member = room.members[index]
    if (!member && !room.game) continue
    players.push({
      seat: index, name: member?.name || room.names[index], bot: !member,
      connected: Boolean(member && Date.now() - member.lastSeen < disconnectDelay)
    })
  }
  return {
    code: room.code, matchId: room.matchId, status: statusOf(room), hostSeat: room.hostSeat, you: seat,
    players, revision: room.revision, inviteUrl: inviteUrl(req, room.code),
    game: room.game ? viewFor(room.game, seat) : null
  }
}

function authenticatedSeat(req, room) {
  const match = /^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization || '')
  const seat = match ? room.members.findIndex(member => member?.token === match[1]) : -1
  if (seat < 0) throw new HttpError(401, 'Սենյակ մուտք գործելու համար նորից միացեք։')
  room.members[seat].lastSeen = Date.now()
  room.lastVisit = Date.now()
  const host = room.members[room.hostSeat]
  if (statusOf(room) !== 'playing' && host && room.lastVisit - host.lastSeen >= disconnectDelay) {
    room.hostSeat = seat
    room.revision++
  }
  return seat
}

async function staticFile(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    throw new HttpError(405, 'Այս գործողությունը հասանելի չէ։')
  }
  if (pathname === '/school' || pathname === '/play') {
    const query = new URL(req.url, 'http://localhost').search
    res.writeHead(308, { Location: pathname + '/' + query })
    res.end()
    return
  }
  const school = pathname.startsWith('/school/')
  const root = school ? schoolDir : publicDir
  const relative = (school ? pathname.slice(8) : pathname.replace(/^\/(?:play\/)?/, '')) || 'index.html'
  const type = mime[path.extname(relative).toLowerCase()]
  if (relative.split('/').some(part => !part || part.startsWith('.')) ||
      relative.includes('\\') || !type ||
      (!school && !publicFiles.has(relative) && !relative.startsWith('assets/'))) {
    throw new HttpError(404, 'Էջը չի գտնվել։')
  }
  let file, info
  try {
    const [base, resolved] = await Promise.all([realpath(root), realpath(path.join(root, relative))])
    if (!resolved.startsWith(base + path.sep)) throw new Error()
    info = await stat(resolved)
    if (!info.isFile()) throw new Error()
    file = resolved
  } catch {
    throw new HttpError(404, 'Էջը չի գտնվել։')
  }
  const headers = { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache' }
  let range
  if (type === 'video/mp4') {
    headers['Accept-Ranges'] = 'bytes'
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
    if (match && (match[1] || match[2])) {
      const start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]))
      const end = match[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1
      if (start >= info.size || start > end) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end()
        return
      }
      range = { start, end }
      headers['Content-Length'] = end - start + 1
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size
    }
  }
  res.writeHead(range ? 206 : 200, headers)
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file, range)
  res.once('close', () => stream.destroy())
  stream.on('error', () => res.destroy()).pipe(res)
}

function createRoomService({ botDelay = 660 } = {}) {
  const rooms = new Map()

  function dropRoom(room) {
    clearTimeout(room.botTimer)
    rooms.delete(room.code)
  }

  function botTurn(room) {
    const game = room.game
    if (!game || !Number.isInteger(game.turn)) return false
    const member = room.members[game.turn]
    return !member || Date.now() - member.lastSeen >= disconnectDelay
  }

  function scheduleBot(room) {
    if (rooms.get(room.code) !== room || room.botTimer || !botTurn(room)) return
    room.botTimer = setTimeout(() => {
      room.botTimer = null
      if (rooms.get(room.code) !== room || !botTurn(room)) return
      try {
        const seat = room.game.turn
        applyAction(room.game, seat, botAction(room.game, seat), { automated: true })
        room.revision++
        scheduleBot(room)
      } catch (err) {
        console.error('Blot bot turn failed', err)
      }
    }, botDelay)
    room.botTimer.unref()
  }

  const cleanup = setInterval(() => {
    const now = Date.now()
    for (const room of rooms.values()) {
      if (now - room.lastVisit > roomLifetime) dropRoom(room)
      else scheduleBot(room)
    }
  }, 15_000)
  cleanup.unref()

  async function api(req, res, pathname) {
    if (req.method === 'GET' && pathname === '/api/health') return json(res, 200, { ok: true })
    const create = req.method === 'POST' && pathname === '/api/rooms'
    const match = /^\/api\/rooms\/([A-Za-z2-9]{6})(?:\/(join|start|action|leave))?$/.exec(pathname)
    if (!create && !match) throw new HttpError(404, 'Սենյակը չի գտնվել։')
    const body = req.method === 'POST' ? await readBody(req) : {}
    if (create) {
      if (rooms.size >= 2000) throw new HttpError(503, 'Բոլոր սենյակները զբաղված են։ Փորձեք ավելի ուշ։')
      const player = newPlayer(body.name)
      let code
      do {
        code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
      } while (rooms.has(code))
      const room = {
        code, hostSeat: 0, members: [player, null, null, null], names: [], game: null, matchId: null,
        botTimer: null, lastVisit: Date.now(), revision: 1
      }
      rooms.set(code, room)
      return json(res, 201, { code, seat: 0, token: player.token, room: snapshot(req, room, 0) })
    }
    const room = rooms.get(match[1].toUpperCase())
    if (!room) throw new HttpError(404, 'Այս կոդով սենյակ չկա։ Ստուգեք կոդը։')
    const command = match[2]
    if (command === 'join' && req.method === 'POST') {
      if (room.game) throw new HttpError(409, 'Խաղն արդեն սկսվել է։')
      const seat = room.members.indexOf(null)
      if (seat < 0) throw new HttpError(409, 'Սենյակում ազատ տեղ չկա։')
      const player = newPlayer(body.name)
      room.members[seat] = player
      room.lastVisit = Date.now()
      room.revision++
      return json(res, 200, { code: room.code, seat, token: player.token, room: snapshot(req, room, seat) })
    }
    const seat = authenticatedSeat(req, room)
    if (!command && req.method === 'GET') {
      scheduleBot(room)
      return json(res, 200, snapshot(req, room, seat))
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Այս գործողությունը հասանելի չէ։')
    if (command === 'start') {
      if (seat !== room.hostSeat) throw new HttpError(403, 'Խաղը կարող է սկսել միայն սենյակի վարողը։')
      if (statusOf(room) === 'playing') throw new HttpError(409, 'Խաղն արդեն սկսվել է։')
      const target = body.target ?? 101
      if (![0, 101, 151, 201, 301].includes(target)) {
        throw new HttpError(400, 'Միավորների սահմանը սխալ է։')
      }
      room.names = room.members.map((member, index) => member?.name || botNames[index])
      room.game = createGame({ names: room.names, target })
      room.matchId = randomUUID()
    } else if (command === 'action') {
      if (!room.game) throw new HttpError(409, 'Խաղը դեռ չի սկսվել։')
      if (body.revision !== room.revision) throw new HttpError(409, 'Խաղի դիրքը փոխվել է։ Թարմացրեք սեղանը։')
      if (!body.action || typeof body.action.type !== 'string') throw new HttpError(400, 'Ընտրեք խաղային քայլը։')
      if (room.game.turn !== seat && !(room.game.phase === 'roundEnd' && body.action.type === 'next')) {
        throw new HttpError(409, 'Այժմ ձեր հերթը չէ։')
      }
      try {
        applyAction(room.game, seat, body.action)
      } catch (err) {
        throw new HttpError(422, err.message || 'Այս քայլը հնարավոր չէ։')
      }
    } else if (command === 'leave') {
      room.members[seat] = null
      if (room.members.every(member => !member)) dropRoom(room)
      else if (seat === room.hostSeat) room.hostSeat = room.members.findIndex(Boolean)
      room.revision++
      scheduleBot(room)
      return json(res, 200, { left: true })
    } else {
      throw new HttpError(405, 'Այս գործողությունը հասանելի չէ։')
    }
    room.revision++
    scheduleBot(room)
    return json(res, 200, snapshot(req, room, seat))
  }

  function close() {
    clearInterval(cleanup)
    for (const room of rooms.values()) dropRoom(room)
  }
  return { api, close }
}

function createHandler(service) {
  return async function handle(req, res, next) {
    try {
      let pathname
      try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname) }
      catch { throw new HttpError(400, 'Հասցեն սխալ է։') }
      const isApi = pathname === '/api/health' || pathname === '/api/rooms' || pathname.startsWith('/api/rooms/')
      const isPlay = pathname === '/play' || pathname.startsWith('/play/')
      if (next && (pathname === '/school' || pathname === '/school/')) {
        res.writeHead(302, { Location: '/' }).end()
        return
      }
      if (next && !isApi && !isPlay) return next()
      res.setHeader('X-Content-Type-Options', 'nosniff')
      if (isApi || pathname.startsWith('/api/')) await service.api(req, res, pathname)
      else await staticFile(req, res, pathname)
    } catch (err) {
      if (!err.status) console.error('Blot request failed', err)
      if (!res.headersSent) json(res, err.status || 500, { error: err.status ? err.message : 'Սերվերի սխալ։ Կրկին փորձեք։' })
    }
  }
}

// Both Vite modes share the standalone server's seat isolation and room lifecycle.
export function blotRoomsPlugin() {
  function configure(server) {
    const service = createRoomService()
    server.middlewares.use(createHandler(service))
    server.httpServer?.once('close', service.close)
  }
  return { name: 'blot-friend-rooms', configureServer: configure, configurePreviewServer: configure }
}

export function createBlotServer(options) {
  const service = createRoomService(options)
  const server = createServer(createHandler(service))
  server.once('close', service.close)
  return server
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const defaultPort = 4191
  let port = Number(process.env.PORT || defaultPort)
  const host = process.env.HOST || '0.0.0.0'
  const server = createBlotServer()
  server.on('error', error => {
    if (!process.env.PORT && error.code === 'EADDRINUSE' && port < defaultPort + 20) {
      server.listen(++port, host)
    } else {
      console.error('Չհաջողվեց գործարկել խաղի սերվերը։', error.message)
      process.exitCode = 1
    }
  })
  server.on('listening', () => console.log('Բլոտ · http://localhost:' + server.address().port))
  server.listen(port, host)
}
