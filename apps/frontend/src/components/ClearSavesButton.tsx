import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { clearSavedGames } from '../services/storage';
import { cancelPendingGameAutosave } from '../store/gameStore';

export function ClearSavesButton({ className, label }: { className: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null);

  async function handleClear() {
    if (!window.confirm('Delete all offline saved games in this browser? Your profile and settings will be kept. An active game can save again after its next move.')) return;
    setBusy(true);
    setFeedback(null);
    cancelPendingGameAutosave();
    try {
      await clearSavedGames();
      setFeedback({ message: 'Offline saved games cleared.' });
    } catch (error) {
      console.error('Unable to clear offline saved games', error);
      setFeedback({ message: 'Unable to clear saves. Close other GREEDSTREET tabs and try again.', error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <button type="button" onClick={handleClear} disabled={busy} className={`${className} w-full disabled:opacity-50`}>
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        {busy ? 'Clearing…' : label}
      </button>
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'} className={`text-xs ${feedback.error ? 'text-rose-200' : 'text-emerald-200'}`}>
          {feedback.message}
        </p>
      )}
    </div>
  );
}
