import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

/** True when an old form on this device told the person their request went through. */
function saidItWasSent(storageKey: string): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as unknown;
    return stored === true || (Array.isArray(stored) && stored.length > 0);
  } catch {
    return false;
  }
}

function forget(storageKey: string): void {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Storage can be blocked. The notice still closes for this visit.
  }
}

// Earlier versions of this site had forms that said it worked and sent nothing. The browser remembers who used them. This tells those people, and
// only those people, what really happened. Nothing is reported to anyone.
export default function NotSentNotice({ storageKey, children }: { storageKey: string; children: ReactNode }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (saidItWasSent(storageKey)) setShow(true);
    else forget(storageKey);
  }, [storageKey]);

  if (!show) return null;

  return (
    <section aria-label="Correction" className="bg-amber-50 text-amber-900 border border-amber-300 rounded-2xl p-5 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-sm font-medium space-y-3">
        <div>{children}</div>
        <button
          type="button"
          onClick={() => { forget(storageKey); setShow(false); }}
          className="min-h-11 px-5 rounded-xl bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition-colors"
        >
          OK, got it
        </button>
      </div>
    </section>
  );
}
