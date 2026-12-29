import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** What is going on with one photo or video: downloading, a failure, the way out of it. It hangs from
 * the foot of its card, or stands above the anchored photo when given that place (`at`). It never
 * covers the picture (user, 2026-12-29: «cualquier notificación no te tiene que tapar nunca las fotos»). */
export function CardNote({ at, children }: { at?: HTMLElement | null; children: ReactNode }) {
  const note = <div className="card-note-row"><div className="card-note">{children}</div></div>;
  return at === undefined ? note : at && createPortal(note, at);
}
