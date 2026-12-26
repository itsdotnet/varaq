// Starts the worker that opens a demo (sw.js), from the main page and from the closed page (door.js).
import './key.js'

export const canOpenDemos = 'serviceWorker' in navigator && 'DecompressionStream' in window && Boolean(window.crypto?.subtle)
export const otherBrowser = 'Demo bu yerda ochilmaydi. Havolani Safari yoki Chrome’da oching.'

/** The demos have a key of their own, made from the page's key. */
export async function keepDemoKey(raw) {
  const page = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey'])
  const how = { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('files') }
  await self.keepKey(await crypto.subtle.deriveKey(how, page, { name: 'AES-GCM', length: 256 }, false, ['decrypt']))
}

/** One worker for each demo: `folder` is its address. */
export const startWorker = (folder) => navigator.serviceWorker.register(new URL('sw.js', import.meta.url), { scope: folder, updateViaCache: 'none' })
