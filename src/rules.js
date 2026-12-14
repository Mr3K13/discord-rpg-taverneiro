export function decide(action, enrolled, count, capacity) {
  if (action === 'join') {
    if (enrolled) return { change: null, text: '❌ Você já está inscrito nesta campanha.' };
    if (count >= capacity) return { change: null, text: '❌ Esta campanha está lotada. Tente novamente quando surgir uma vaga.' };
    return { change: 'add', text: '✅ Você entrou na campanha! Seu cargo foi atribuído.' };
  }
  if (!enrolled) return { change: null, text: '❌ Você não está inscrito nesta campanha.' };
  return { change: 'remove', text: '✅ Você saiu da campanha. Seu cargo foi removido.' };
}
export function createLock() {
  const tails = new Map();
  return async (key, job) => {
    const previous = tails.get(key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(job);
    tails.set(key, current);
    try { return await current; }
    finally { if (tails.get(key) === current) tails.delete(key); }
  };
}
