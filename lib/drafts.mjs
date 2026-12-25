function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("hisaabbolo-drafts", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("drafts", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function draftStore(action, value) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "drafts",
        action === "getAll" ? "readonly" : "readwrite",
      );
      const req = tx
        .objectStore("drafts")
        [action](...(value === undefined ? [] : [value]));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
