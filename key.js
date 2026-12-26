// Keeps the demos' key in this browser. It can only be used here: a script cannot read it out, and it is never sent.
// Used by the pages (as a module) and by the worker (importScripts).
{
  const ask = async (mode, act) => {
    const base = await new Promise((done, fail) => {
      const opening = indexedDB.open('varaq', 1)
      opening.onupgradeneeded = () => opening.result.createObjectStore('keys')
      opening.onsuccess = () => done(opening.result)
      opening.onerror = () => fail(opening.error)
    })
    try {
      return await new Promise((done, fail) => {
        const asked = act(base.transaction('keys', mode).objectStore('keys'))
        asked.onsuccess = () => done(asked.result)
        asked.onerror = () => fail(asked.error)
      })
    } finally { base.close() }
  }
  self.keptKey = () => ask('readonly', (keys) => keys.get('files'))
  self.keepKey = (key) => ask('readwrite', (keys) => keys.put(key, 'files'))
}
