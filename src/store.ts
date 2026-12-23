/** Cihazda tutulan küçük tercihler */
export const store = {
  get(k: string) { try { return localStorage.getItem('dr.' + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem('dr.' + k, v); } catch { /* gizli mod */ } },
  del(k: string) { try { localStorage.removeItem('dr.' + k); } catch { /* gizli mod */ } },
};
