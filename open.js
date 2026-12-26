// Opens the page with the key from the link: the part after #, which a browser never sends to a server.
import { canOpenDemos, keepDemoKey, otherBrowser, startWorker } from './worker.js'

const main = document.querySelector('main')
const closed = main.innerHTML

const bytes = (key) => Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

function stayClosed(message, retry) {
  main.innerHTML = closed
  document.title = 'Yopiq sahifa'
  if (message) main.querySelector('[role=status]').textContent = message
  if (retry) {
    const button = document.createElement('button')
    button.className = 'retry'
    button.textContent = 'Qayta urinish'
    button.addEventListener('click', open)
    main.append(button)
  }
}

async function open() {
  const key = location.hash.slice(1)
  if (!key) return stayClosed()
  if (!window.crypto?.subtle) return stayClosed('Bu brauzer sahifani ocha olmaydi. Havolani Chrome yoki Safari’da oching.')
  stayClosed('Ochilmoqda…')
  let sealed
  try {
    const answer = await fetch('data.bin', { cache: 'no-cache' }) // always the newest
    if (!answer.ok) throw new Error(answer.status)
    sealed = await answer.arrayBuffer()
  } catch {
    return stayClosed('Sahifa yuklanmadi. Internetni tekshiring.', true)
  }
  try {
    const aes = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt'])
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12) }, aes, sealed.slice(12))
    main.innerHTML = new TextDecoder().decode(text)
    document.title = main.querySelector('h1').textContent
  } catch { // a wrong, cut or old key: decryption fails as a whole, it never shows a part
    return stayClosed('Havola to‘liq emas yoki eskirgan. Yangi havolani so‘rang.')
  }
  readyDemos(bytes(key))
}

/** Gets the demos ready to open. A browser that cannot do it says so in the row; the link with its key stays here, to be opened elsewhere. */
async function readyDemos(key) {
  const links = [...main.querySelectorAll('[data-demo]')]
  if (!links.length) return
  try {
    if (!canOpenDemos) throw new Error('old browser')
    await keepDemoKey(key)
    for (const link of links) startWorker(link.href).catch(() => { /* the demo's own page tries again */ })
  } catch {
    for (const link of links) {
      link.removeAttribute('href')
      link.querySelector('.name span').textContent = otherBrowser
    }
  }
}

main.addEventListener('click', (event) => {
  const button = event.target.closest('[data-open]')
  if (!button) return
  const row = document.getElementById(button.dataset.open)
  row.open = true
  row.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  row.querySelector('summary').focus({ preventScroll: true })
})
addEventListener('hashchange', open)
open()
