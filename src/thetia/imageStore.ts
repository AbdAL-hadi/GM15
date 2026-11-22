const dbName = 'thetia-product-images-v1'
const storeName = 'images'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function putImages(files: Map<string, File>): Promise<void> {
  if (!files.size) return
  const db = await openDb()
  try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction(storeName, 'readwrite'); const store = transaction.objectStore(storeName); files.forEach((file, id) => store.put(file, id)); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error) }) } finally { db.close() }
}
export async function getImage(id: string): Promise<Blob | undefined> {
  const db = await openDb()
  try { return await new Promise((resolve, reject) => { const req = db.transaction(storeName).objectStore(storeName).get(id); req.onsuccess = () => resolve(req.result as Blob | undefined); req.onerror = () => reject(req.error) }) } finally { db.close() }
}
export async function deleteImages(ids: string[]): Promise<void> {
  if (!ids.length) return
  const db = await openDb()
  try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction(storeName, 'readwrite'); ids.forEach(id => transaction.objectStore(storeName).delete(id)); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error) }) } finally { db.close() }
}

export async function validateImage(file: File): Promise<string | null> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'image-type'
  if (file.size > 5 * 1024 * 1024) return 'image-size'
  try { const bitmap = await createImageBitmap(file); bitmap.close(); return null } catch { return 'image-decode' }
}
