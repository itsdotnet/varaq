// Opens the encrypted files of one demo in the browser, so that it works like any other site: links, menus, back, PDF.
// Every demo has a worker of its own; it answers only for the demo's folder. The key stays in this browser (key.js).
importScripts('key.js')

const folder = new URL(registration.scope).pathname
const root = new URL('./', location.href)
const shell = ['404.html', 'page.css', 'fonts/onest-latin-wght-normal.woff2', 'fonts/outfit-latin-700-normal.woff2'].map((file) => new URL(file, root).href)
const listAddress = new URL('data.bin', registration.scope).href
const store = () => caches.open(folder)

const PATIENCE = 4000 // ms to wait for news about a version when there is already one to show
const FRESH = 5000 // ms in which the list is not asked for again

addEventListener('install', (event) => {
  skipWaiting()
  event.waitUntil(store().then((cache) => cache.addAll(shell.map((file) => new Request(file, { cache: 'no-cache' })))))
})
addEventListener('activate', (event) => event.waitUntil(clients.claim()))
addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== root.origin || request.method !== 'GET') return
  if (url.pathname.startsWith(folder)) event.respondWith(answer(request, url))
  else if (shell.includes(url.href)) event.respondWith(fetch(request).catch(() => store().then((cache) => cache.match(url.href))))
})

async function unseal(key, sealed) {
  const bytes = new Uint8Array(sealed)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))
}
const unpack = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')))

/* ---------- the list of files: which version of the demo is shown ---------- */

let current // { version, key, files: Map(path → [name, type, packed]) }
let checked = 0

async function openList(sealed) {
  const key = await keptKey()
  if (!key) throw new Error('closed')
  const files = await unseal(key, sealed).then((bytes) => unpack(bytes).json()).catch(() => { throw new Error('old link') })
  return { version: new Uint8Array(sealed, 0, 12).join('.'), key, files: new Map(Object.entries(files)) }
}

/** The version in use; a worker that was put to sleep finds it in the cache again. */
async function inUse() {
  if (current) return current
  const kept = await (await store()).match(listAddress)
  return kept && (current = await openList(await kept.arrayBuffer()))
}

/** The newest version. Without internet: the one in use. */
async function newest() {
  const before = await inUse().catch(() => undefined)
  if (before && Date.now() - checked < FRESH) return before
  let sealed
  try {
    const fresh = await fetch(listAddress, { cache: 'no-cache', signal: before && AbortSignal.timeout(PATIENCE) })
    if (!fresh.ok) throw new Error(fresh.status)
    sealed = await fresh.arrayBuffer()
  } catch {
    if (before) return before
    throw new Error('offline')
  }
  const list = await openList(sealed)
  checked = Date.now()
  if (list.version === before?.version) return before
  current = list
  const cache = await store()
  await cache.put(listAddress, new Response(sealed))
  const used = new Set([...list.files.values()].map(([name]) => name))
  for (const { url } of await cache.keys()) if (url.includes('/f/') && !used.has(url.split('/').at(-1))) await cache.delete(url)
  return list
}

/* ---------- the files ---------- */

async function read({ key }, [name, , packed]) {
  const address = new URL(`f/${name}`, root).href
  const cache = await store()
  let sealed = await cache.match(address)
  if (!sealed) {
    sealed = await fetch(address, { cache: 'no-store' })
    if (!sealed.ok) throw new Error('offline')
    await cache.put(address, sealed.clone()).catch(() => { /* the phone is full: it is loaded again next time */ })
  }
  const bytes = await unseal(key, await sealed.arrayBuffer())
  return packed ? unpack(bytes).arrayBuffer() : bytes
}

/** An address that a program makes up itself: the program in the nearest folder opens it. */
function program(files, path) {
  for (let at = path.lastIndexOf('/'); at > 0; at = path.lastIndexOf('/', at - 1)) {
    const found = files.get(`${path.slice(0, at)}/index.html`)
    if (found) return found
  }
}

async function answer(request, url) {
  const isPage = request.mode === 'navigate'
  try {
    const list = isPage || url.href === listAddress ? await newest() : await inUse() ?? await newest()
    if (url.href === listAddress) return new Response(list.version) // a page asks which version is in use
    const path = decodeURIComponent(url.pathname.slice(folder.length))
    const file = path === '' || path.endsWith('/') ? `${path}index.html` : path
    if (!list.files.has(file) && list.files.has(`${file}/index.html`)) return Response.redirect(`${url.pathname}/${url.search}`, 301)
    const missing = list.files.get('404.html') // a site with a page of its own for this
    const found = list.files.get(file) ?? (isPage && !missing ? program(list.files, file) : undefined)
    const entry = found ?? missing
    if (!entry) return isPage ? closed('Bunday sahifa yo‘q.') : new Response(null, { status: 404 })
    return new Response(await read(list, entry), { status: found ? 200 : 404, headers: { 'Content-Type': entry[1], 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch (error) {
    if (!isPage) return Response.error()
    if (error.message === 'closed') return closed()
    if (error.message === 'old link') return closed('Havola eskirgan. Yangi havolani so‘rang.')
    return closed('Sahifa yuklanmadi. Internetni tekshiring.', true)
  }
}

/** The closed page without its script (door.js would start this worker again), with the reason and, when it can help, a way to try again. */
async function closed(reason, retry) {
  const page = (await (await (await store()).match(shell[0])).text()).replace(/<script.*<\/script>/, '')
  const said = reason ? page.replace(/(role="status">)[^<]*<\/p>/, `$1${reason}</p>${retry ? '<a class="retry" href="">Qayta urinish</a>' : ''}`) : page
  return new Response(said, { status: retry ? 503 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}
