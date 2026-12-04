import { Printer, X } from 'lucide-react';
import { Registration, User } from '../types';

interface EntryPassModalProps {
  registration: Registration;
  user: User;
  onClose: () => void;
}

export function EntryPassModal({ registration, user, onClose }: EntryPassModalProps) {
  // Deterministic 7x7 verification grid seeded from registration number
  const cells = Array.from({ length: 49 }, (_, idx) => {
    const code = registration.regNumber.charCodeAt(idx % registration.regNumber.length);
    return (code + idx * 7) % 3 !== 0;
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#121826] border border-slate-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4 mb-5">
          <div>
            <div className="text-xs font-medium text-emerald-400">Official Digital Entry Pass</div>
            <h3 className="text-xl font-bold text-white mt-1">{registration.eventTitle || 'Campus Event'}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="no-print p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-5 mb-6">
          <div
            aria-label="Verification code matrix"
            className="grid grid-cols-7 gap-1 p-2.5 bg-white rounded-xl shrink-0"
          >
            {cells.map((filled, i) => (
              <span
                key={i}
                className={`w-2.5 h-2.5 rounded-[1px] ${filled ? 'bg-slate-950' : 'bg-slate-200'}`}
              />
            ))}
          </div>
          <div className="space-y-1.5 text-sm min-w-0">
            <div className="font-mono-num text-xs font-semibold text-indigo-300 truncate">
              {registration.regNumber}
            </div>
            <div className="text-white font-semibold truncate">{user.fullName}</div>
            <div className="text-xs text-slate-400 truncate">
              {user.department || 'General'} · {registration.status.toUpperCase()}
            </div>
            {registration.teamName && (
              <div className="text-xs text-slate-300 truncate">Team: {registration.teamName}</div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-800 pt-4 mb-6">
          <div>
            <span className="text-slate-400 block">Date & Time</span>
            <span className="font-mono-num text-slate-100 mt-0.5 block">
              {registration.eventDate || 'TBA'} {registration.eventTime || ''}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Venue</span>
            <span className="text-slate-100 mt-0.5 block">{registration.venue || 'Main Campus'}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Payment</span>
            <span className="font-mono-num text-emerald-400 mt-0.5 block uppercase">
              {registration.paymentStatus}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Gate Check-In</span>
            <span className="text-slate-100 mt-0.5 block">
              {registration.checkedIn ? 'Checked In' : 'Pending Arrival'}
            </span>
          </div>
        </div>

        <div className="no-print flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-300 border border-slate-700 rounded-lg hover:text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Pass
          </button>
        </div>
      </div>
    </div>
  );
}
