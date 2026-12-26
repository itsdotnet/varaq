// The closed page of an address inside a demo. With the key in this browser it starts the worker, which then opens the address.
// Only for a closed page from the server: the worker's own (sw.js) comes without this script, it has already said what is wrong.
import { canOpenDemos, otherBrowser, startWorker } from './worker.js'

const status = document.querySelector('[role=status]')
const folder = location.pathname.match(/^.*?\/[a-z]\//)?.[0]
const SOON = 20_000 // ms: when the worker still does not answer after a try this fresh, one more would not help

async function open() {
  if (!canOpenDemos) { status.textContent = otherBrowser; return }
  if (!await self.keptKey()) return
  if (Date.now() - sessionStorage.getItem('tried') < SOON) throw new Error('tried')
  status.textContent = 'Ochilmoqda…'
  await startWorker(folder)
  await Promise.race([navigator.serviceWorker.ready, new Promise((_, fail) => { setTimeout(fail, SOON) })])
  sessionStorage.setItem('tried', Date.now())
  location.reload()
}

if (folder) open().catch(() => { status.textContent = otherBrowser })
