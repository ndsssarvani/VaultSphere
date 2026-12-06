import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock } from 'lucide-react';
import { api, OwnedDocument } from '../api/client';

interface ExtendExpiryModalProps {
  doc: OwnedDocument;
  onClose: () => void;
  onExtended: () => void;
}

export const ExtendExpiryModal: React.FC<ExtendExpiryModalProps> = ({
  doc,
  onClose,
  onExtended,
}) => {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('18:00');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!date || !time) {
      setError('Please select both date and time');
      return;
    }

    const candidate = new Date(`${date}T${time}`);
    if (Number.isNaN(candidate.getTime()) || candidate.getTime() <= Date.now()) {
      setError('New expiry date and time must be in the future');
      return;
    }

    setSaving(true);
    try {
      await api(`/api/documents/${doc.id}/expiry`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresAt: candidate.toISOString() }),
      });
      onExtended();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extend expiry');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" /> Extend Document Expiry
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{doc.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs text-slate-300 bg-slate-950 border border-slate-800 rounded-lg p-3">
          Current Expiry:{' '}
          <strong>
            {doc.expires_at ? new Date(doc.expires_at).toLocaleString() : 'No Expiry'}
          </strong>
          <div className="text-slate-500 mt-1">Timezone: {tz} (stored in UTC)</div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1">New Expiry Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">New Expiry Time</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
            >
              {saving ? 'Updating...' : 'Confirm Extension'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
