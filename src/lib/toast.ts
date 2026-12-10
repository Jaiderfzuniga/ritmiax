import { create } from 'zustand';

type ToastState = { message: string | null; kind: 'ok' | 'error'; id: number };

export const useToast = create<ToastState>(() => ({ message: null, kind: 'ok', id: 0 }));

let timer: ReturnType<typeof setTimeout> | undefined;

/** Muestra un aviso breve arriba de la pantalla (lo dibuja <Toast/> en el layout). */
export function showToast(message: string, kind: 'ok' | 'error' = 'ok') {
  clearTimeout(timer);
  useToast.setState((s) => ({ message, kind, id: s.id + 1 }));
  timer = setTimeout(() => useToast.setState({ message: null }), kind === 'error' ? 3800 : 2600);
}
