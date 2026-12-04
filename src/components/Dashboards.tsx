import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Download, Plus, Ticket, Trash2 } from 'lucide-react';
import { apiRequest } from '../api';
import {
  AnnouncementItem,
  CampusEvent,
  Category,
  Registration,
  ResultItem,
  User,
} from '../types';
import { EntryPassModal } from './EntryPassModal';

interface DashboardsProps {
  user: User;
  onOpenEvent: (eventId: number) => void;
  onBrowseEvents: () => void;
}

export function Dashboards({ user, onOpenEvent, onBrowseEvents }: DashboardsProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activePass, setActivePass] = useState<Registration | null>(null);

  // Participant data
  const [pRegs, setPRegs] = useState<Registration[]>([]);
  const [pResults, setPResults] = useState<ResultItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  // Organizer data
  const [orgEvents, setOrgEvents] = useState<CampusEvent[]>([]);
  const [orgRegs, setOrgRegs] = useState<Registration[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newEvent, setNewEvent] = useState({
    title: '',
    categoryId: 1,
    eventType: 'technical',
    eventDate: '2026-06-01',
    eventTime: '10:00',
    venue: '',
    maxParticipants: 100,
    fees: 0,
    description: '',
    rules: '',
    prizes: '',
  });
  const [scoreForm, setScoreForm] = useState({ registrationId: 0, rank: 1, score: 95, remarks: '' });

  // Faculty data
  const [facEvents, setFacEvents] = useState<CampusEvent[]>([]);
  const [judges, setJudges] = useState<User[]>([]);
  const [annForm, setAnnForm] = useState({ title: '', message: '', targetRole: 'all' });

  // Judge data
  const [judgeEntries, setJudgeEntries] = useState<Registration[]>([]);

  // Admin data
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [adminEvents, setAdminEvents] = useState<CampusEvent[]>([]);
  const [adminStats, setAdminStats] = useState({
    users: 0,
    pendingApprovals: 0,
    events: 0,
    registrations: 0,
  });
  const [catForm, setCatForm] = useState({ name: '', color: '#6366f1', description: '' });

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (user.role === 'participant') {
        const data = await apiRequest<{
          registrations: Registration[];
          results: ResultItem[];
          announcements: AnnouncementItem[];
        }>('/api/participant/dashboard');
        setPRegs(data.registrations);
        setPResults(data.results);
        setAnnouncements(data.announcements);
      } else if (user.role === 'organizer') {
        const data = await apiRequest<{
          myEvents: CampusEvent[];
          registrations: Registration[];
          categories: Category[];
        }>('/api/organizer/dashboard');
        setOrgEvents(data.myEvents);
        setOrgRegs(data.registrations);
        setCategories(data.categories);
        if (data.registrations[0]) {
          setScoreForm((s) => ({ ...s, registrationId: s.registrationId || data.registrations[0].id }));
        }
      } else if (user.role === 'faculty') {
        const data = await apiRequest<{
          events: CampusEvent[];
          judges: User[];
          announcements: AnnouncementItem[];
        }>('/api/faculty/dashboard');
        setFacEvents(data.events);
        setJudges(data.judges);
        setAnnouncements(data.announcements);
      } else if (user.role === 'judge') {
        const data = await apiRequest<{ entries: Registration[] }>('/api/judge/dashboard');
        setJudgeEntries(data.entries);
        if (data.entries[0]) {
          setScoreForm((s) => ({ ...s, registrationId: s.registrationId || data.entries[0].id }));
        }
      } else if (user.role === 'admin') {
        const data = await apiRequest<{
          users: User[];
          events: CampusEvent[];
          categories: Category[];
          stats: { users: number; pendingApprovals: number; events: number; registrations: number };
        }>('/api/admin/dashboard');
        setAdminUsers(data.users);
        setAdminEvents(data.events);
        setCategories(data.categories);
        setAdminStats(data.stats);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace');
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleCancelRegistration = async (regId: number) => {
    try {
      await apiRequest(`/api/registrations/${regId}/cancel`, { method: 'POST' });
      setNotice('Registration cancelled.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel');
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/organizer/events', {
        method: 'POST',
        body: JSON.stringify(newEvent),
      });
      setNotice('Event proposal submitted for faculty approval.');
      setNewEvent((prev) => ({ ...prev, title: '', venue: '', description: '', rules: '', prizes: '' }));
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create event');
    }
  };

  const handleUpdateRegStatus = async (regId: number, status: string) => {
    try {
      await apiRequest(`/api/organizer/registrations/${regId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setNotice(`Registration marked ${status}.`);
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleCheckIn = async (registrationId: number) => {
    try {
      await apiRequest('/api/organizer/attendance', {
        method: 'POST',
        body: JSON.stringify({ registrationId }),
      });
      setNotice('Participant checked in.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed');
    }
  };

  const handleSaveScore = async (e: FormEvent) => {
    e.preventDefault();
    if (!scoreForm.registrationId) return;
    try {
      await apiRequest('/api/organizer/results', {
        method: 'POST',
        body: JSON.stringify(scoreForm),
      });
      setNotice('Competition score published.');
      setScoreForm((prev) => ({ ...prev, remarks: '' }));
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish score');
    }
  };

  const exportCsvRoster = (eventId: number, eventTitle: string) => {
    const rows = orgRegs.filter((r) => r.eventId === eventId);
    const header = ['Pass ID', 'Participant', 'Email', 'Department', 'Team', 'Status', 'Payment'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.regNumber,
          `"${(r.participantName || '').replace(/"/g, '""')}"`,
          r.participantEmail || '',
          `"${(r.department || '').replace(/"/g, '""')}"`,
          `"${(r.teamName || '').replace(/"/g, '""')}"`,
          r.status,
          r.paymentStatus,
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-roster.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFacultyReview = async (eventId: number, status: 'active' | 'cancelled') => {
    try {
      await apiRequest(`/api/faculty/events/${eventId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setNotice(`Event updated to ${status}.`);
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const handleAssignJudge = async (eventId: number, judgeId: number) => {
    if (!judgeId) return;
    try {
      await apiRequest(`/api/faculty/events/${eventId}/assign-judge`, {
        method: 'POST',
        body: JSON.stringify({ judgeId }),
      });
      setNotice('Judge assigned.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assignment failed');
    }
  };

  const handlePostAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/faculty/announcements', {
        method: 'POST',
        body: JSON.stringify(annForm),
      });
      setNotice('Announcement published.');
      setAnnForm({ title: '', message: '', targetRole: 'all' });
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post announcement');
    }
  };

  const handleApproveUser = async (userId: number) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/approve`, { method: 'POST' });
      setNotice('User account approved.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve user');
    }
  };

  const handleToggleUser = async (userId: number) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/toggle`, { method: 'POST' });
      setNotice('User account status updated.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  const handleToggleFeatured = async (eventId: number) => {
    try {
      await apiRequest(`/api/admin/events/${eventId}/feature`, { method: 'POST' });
      setNotice('Featured status updated.');
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update event');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(catForm),
      });
      setNotice('Category created.');
      setCatForm({ name: '', color: '#6366f1', description: '' });
      loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="text-xs font-medium text-indigo-400 capitalize">{user.role} Workspace</div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">{user.fullName}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {user.department || 'Campus Member'} · {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseEvents}
          className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Browse Events
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-900 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* PARTICIPANT WORKSPACE */}
          {user.role === 'participant' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Active Registrations</div>
                  <div className="font-mono-num text-3xl font-bold text-white mt-1">
                    {pRegs.filter((r) => r.status !== 'cancelled').length}
                  </div>
                </div>
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Checked-In Events</div>
                  <div className="font-mono-num text-3xl font-bold text-emerald-400 mt-1">
                    {pRegs.filter((r) => r.checkedIn).length}
                  </div>
                </div>
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Published Results</div>
                  <div className="font-mono-num text-3xl font-bold text-indigo-400 mt-1">{pResults.length}</div>
                </div>
              </div>

              <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">My Event Registrations</h2>
                  <span className="font-mono-num text-xs text-slate-400">{pRegs.length} total</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#0E1320] text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-6 py-3 font-medium">Pass ID</th>
                        <th className="px-6 py-3 font-medium">Event</th>
                        <th className="px-6 py-3 font-medium">Date · Venue</th>
                        <th className="px-6 py-3 font-medium">Status</th>
                        <th className="px-6 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {pRegs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                            No registrations yet. Browse upcoming campus events to get your entry pass.
                          </td>
                        </tr>
                      ) : (
                        pRegs.map((reg) => (
                          <tr key={reg.id} className="hover:bg-slate-900/40">
                            <td className="px-6 py-3.5 font-mono-num text-xs text-indigo-300">{reg.regNumber}</td>
                            <td className="px-6 py-3.5">
                              <button
                                type="button"
                                onClick={() => onOpenEvent(reg.eventId)}
                                className="font-medium text-white hover:text-indigo-300 text-left cursor-pointer"
                              >
                                {reg.eventTitle}
                              </button>
                            </td>
                            <td className="px-6 py-3.5 text-slate-400 font-mono-num text-xs">
                              {reg.eventDate} · {reg.venue}
                            </td>
                            <td className="px-6 py-3.5 capitalize text-xs font-medium text-slate-200">
                              {reg.status}
                            </td>
                            <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setActivePass(reg)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:border-indigo-500 cursor-pointer"
                              >
                                <Ticket className="w-3.5 h-3.5" /> Entry Pass
                              </button>
                              {reg.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelRegistration(reg.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
                  <h2 className="text-base font-semibold text-white mb-4">My Competition Results</h2>
                  {pResults.length === 0 ? (
                    <p className="text-sm text-slate-400">Results will appear once judges finalize event scores.</p>
                  ) : (
                    <div className="divide-y divide-slate-800">
                      {pResults.map((res) => (
                        <div key={res.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="font-medium text-white text-sm">{res.eventTitle}</div>
                            <div className="text-xs text-slate-400">{res.remarks || 'Verified score'}</div>
                          </div>
                          <div className="font-mono-num text-right">
                            <div className="text-sm font-semibold text-emerald-400">Rank #{res.rank}</div>
                            <div className="text-xs text-slate-400">{res.score} pts</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
                  <h2 className="text-base font-semibold text-white mb-4">Campus Announcements</h2>
                  {announcements.length === 0 ? (
                    <p className="text-sm text-slate-400">No announcements posted right now.</p>
                  ) : (
                    <div className="divide-y divide-slate-800">
                      {announcements.map((a) => (
                        <div key={a.id} className="py-3">
                          <div className="font-medium text-white text-sm">{a.title}</div>
                          <p className="text-xs text-slate-400 mt-1">{a.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ORGANIZER WORKSPACE */}
          {user.role === 'organizer' && (
            <div className="space-y-6">
              <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
                <h2 className="text-base font-semibold text-white mb-4">Propose New Event</h2>
                <form onSubmit={handleCreateEvent} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    required
                    placeholder="Event title"
                    value={newEvent.title}
                    onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <select
                    value={newEvent.categoryId}
                    onChange={(e) => setNewEvent({ ...newEvent, categoryId: Number(e.target.value) })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newEvent.eventType}
                    onChange={(e) => setNewEvent({ ...newEvent, eventType: e.target.value })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    {['technical', 'cultural', 'sports', 'workshop', 'seminar', 'hackathon'].map((t) => (
                      <option key={t} value={t}>
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={newEvent.eventDate}
                    onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono-num"
                  />
                  <input
                    placeholder="Venue (e.g. Main Auditorium)"
                    value={newEvent.venue}
                    onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      placeholder="Capacity"
                      value={newEvent.maxParticipants}
                      onChange={(e) => setNewEvent({ ...newEvent, maxParticipants: Number(e.target.value) })}
                      className="px-3 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Fee (₹)"
                      value={newEvent.fees}
                      onChange={(e) => setNewEvent({ ...newEvent, fees: Number(e.target.value) })}
                      className="px-3 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono-num"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    placeholder="Event description"
                    value={newEvent.description}
                    onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                    className="md:col-span-3 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <div className="md:col-span-3 flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Submit for Faculty Approval
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800">
                  <h2 className="text-base font-semibold text-white">Managed Events & CSV Export</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#0E1320] text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-6 py-3 font-medium">Event</th>
                        <th className="px-6 py-3 font-medium">Date</th>
                        <th className="px-6 py-3 font-medium">Status</th>
                        <th className="px-6 py-3 font-medium text-right">Capacity</th>
                        <th className="px-6 py-3 font-medium text-right">Roster</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {orgEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-6 py-3.5 font-medium text-white">{ev.title}</td>
                          <td className="px-6 py-3.5 font-mono-num text-xs text-slate-400">{ev.eventDate}</td>
                          <td className="px-6 py-3.5 capitalize text-xs text-slate-200">{ev.status}</td>
                          <td className="px-6 py-3.5 font-mono-num text-xs text-right text-slate-300">
                            {ev.regCount || 0} / {ev.maxParticipants}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => exportCsvRoster(ev.id, ev.title)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg text-slate-200 hover:border-indigo-500 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" /> CSV
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800">
                  <h2 className="text-base font-semibold text-white">Participant Roster & Gate Check-In</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#0E1320] text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-6 py-3 font-medium">Pass ID</th>
                        <th className="px-6 py-3 font-medium">Participant</th>
                        <th className="px-6 py-3 font-medium">Event</th>
                        <th className="px-6 py-3 font-medium">Status</th>
                        <th className="px-6 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {orgRegs.map((reg) => (
                        <tr key={reg.id}>
                          <td className="px-6 py-3.5 font-mono-num text-xs text-indigo-300">{reg.regNumber}</td>
                          <td className="px-6 py-3.5">
                            <div className="font-medium text-white">{reg.participantName}</div>
                            <div className="text-xs text-slate-400">{reg.participantEmail}</div>
                          </td>
                          <td className="px-6 py-3.5 text-slate-300">{reg.eventTitle}</td>
                          <td className="px-6 py-3.5 text-xs capitalize text-slate-200">
                            {reg.status} {reg.checkedIn ? '· Checked In' : ''}
                          </td>
                          <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                            {reg.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateRegStatus(reg.id, 'approved')}
                                className="px-2.5 py-1 text-xs font-medium bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-lg cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {!reg.checkedIn && (
                              <button
                                type="button"
                                onClick={() => handleCheckIn(reg.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 rounded-lg cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Check In
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* FACULTY WORKSPACE */}
          {user.role === 'faculty' && (
            <div className="space-y-6">
              <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800">
                  <h2 className="text-base font-semibold text-white">Event Approvals & Judge Assignment</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#0E1320] text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-6 py-3 font-medium">Event</th>
                        <th className="px-6 py-3 font-medium">Organizer</th>
                        <th className="px-6 py-3 font-medium">Status</th>
                        <th className="px-6 py-3 font-medium">Assign Judge</th>
                        <th className="px-6 py-3 font-medium text-right">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {facEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-6 py-3.5">
                            <div className="font-medium text-white">{ev.title}</div>
                            <div className="text-xs text-slate-400 font-mono-num">
                              {ev.eventDate} · {ev.venue}
                            </div>
                          </td>
                          <td className="px-6 py-3.5 text-slate-300">{ev.organizerName}</td>
                          <td className="px-6 py-3.5 text-xs capitalize text-slate-200">{ev.status}</td>
                          <td className="px-6 py-3.5">
                            <select
                              defaultValue=""
                              onChange={(e) => handleAssignJudge(ev.id, Number(e.target.value))}
                              className="px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-slate-200"
                            >
                              <option value="" disabled>
                                {ev.assignedJudges?.length ? ev.assignedJudges.join(', ') : 'Select judge'}
                              </option>
                              {judges.map((j) => (
                                <option key={j.id} value={j.id}>
                                  {j.fullName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                            {ev.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => handleFacultyReview(ev.id, 'active')}
                                className="px-3 py-1.5 text-xs font-medium bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-lg cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {ev.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => handleFacultyReview(ev.id, 'cancelled')}
                                className="px-3 py-1.5 text-xs font-medium bg-rose-600/20 text-rose-300 border border-rose-500/30 rounded-lg cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
                <h2 className="text-base font-semibold text-white mb-4">Publish Campus Announcement</h2>
                <form onSubmit={handlePostAnnouncement} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    required
                    placeholder="Announcement title"
                    value={annForm.title}
                    onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                    className="md:col-span-2 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <select
                    value={annForm.targetRole}
                    onChange={(e) => setAnnForm({ ...annForm, targetRole: e.target.value })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    <option value="all">All Users</option>
                    <option value="participant">Participants</option>
                    <option value="organizer">Organizers</option>
                  </select>
                  <textarea
                    required
                    rows={2}
                    placeholder="Message body..."
                    value={annForm.message}
                    onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
                    className="md:col-span-3 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <div className="md:col-span-3 flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                    >
                      Post Announcement
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* JUDGE WORKSPACE */}
          {user.role === 'judge' && (
            <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
              <h2 className="text-base font-semibold text-white mb-4">Evaluate Assigned Entries</h2>
              {judgeEntries.length === 0 ? (
                <p className="text-sm text-slate-400">No approved participant entries are assigned to you yet.</p>
              ) : (
                <form onSubmit={handleSaveScore} className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <select
                    value={scoreForm.registrationId}
                    onChange={(e) => setScoreForm({ ...scoreForm, registrationId: Number(e.target.value) })}
                    className="md:col-span-2 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    {judgeEntries.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.eventTitle} — {entry.participantName} ({entry.regNumber})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    placeholder="Rank"
                    value={scoreForm.rank}
                    onChange={(e) => setScoreForm({ ...scoreForm, rank: Number(e.target.value) })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Score"
                    value={scoreForm.score}
                    onChange={(e) => setScoreForm({ ...scoreForm, score: Number(e.target.value) })}
                    className="px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono-num"
                  />
                  <input
                    placeholder="Judge remarks"
                    value={scoreForm.remarks}
                    onChange={(e) => setScoreForm({ ...scoreForm, remarks: e.target.value })}
                    className="md:col-span-3 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                  >
                    Publish Score
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ADMIN WORKSPACE */}
          {user.role === 'admin' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Total Users</div>
                  <div className="font-mono-num text-3xl font-bold text-white mt-1">{adminStats.users}</div>
                </div>
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Pending Approvals</div>
                  <div className="font-mono-num text-3xl font-bold text-amber-400 mt-1">
                    {adminStats.pendingApprovals}
                  </div>
                </div>
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Total Events</div>
                  <div className="font-mono-num text-3xl font-bold text-indigo-400 mt-1">{adminStats.events}</div>
                </div>
                <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400">Registrations</div>
                  <div className="font-mono-num text-3xl font-bold text-emerald-400 mt-1">
                    {adminStats.registrations}
                  </div>
                </div>
              </div>

              <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800">
                  <h2 className="text-base font-semibold text-white">User Directory & Approvals</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#0E1320] text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-6 py-3 font-medium">Name</th>
                        <th className="px-6 py-3 font-medium">Email</th>
                        <th className="px-6 py-3 font-medium">Role</th>
                        <th className="px-6 py-3 font-medium">Approval</th>
                        <th className="px-6 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {adminUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="px-6 py-3.5 font-medium text-white">{u.fullName}</td>
                          <td className="px-6 py-3.5 text-slate-400">{u.email}</td>
                          <td className="px-6 py-3.5 capitalize text-slate-200">{u.role}</td>
                          <td className="px-6 py-3.5 text-xs">
                            {u.isApproved ? (
                              <span className="text-emerald-400">Approved</span>
                            ) : (
                              <span className="text-amber-400">Pending</span>
                            )}
                            {!u.isActive && <span className="text-rose-400 ml-2">(Inactive)</span>}
                          </td>
                          <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                            {!u.isApproved && (
                              <button
                                type="button"
                                onClick={() => handleApproveUser(u.id)}
                                className="px-3 py-1.5 text-xs font-medium bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-lg cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {u.id !== user.id && (
                              <button
                                type="button"
                                onClick={() => handleToggleUser(u.id)}
                                className="px-3 py-1.5 text-xs font-medium border border-slate-700 text-slate-300 rounded-lg hover:text-white cursor-pointer"
                              >
                                {u.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-800">
                    <h2 className="text-base font-semibold text-white">Event Highlights</h2>
                  </div>
                  <div className="divide-y divide-slate-800">
                    {adminEvents.map((ev) => (
                      <div key={ev.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="font-medium text-white text-sm truncate">{ev.title}</div>
                          <div className="text-xs text-slate-400 capitalize">
                            {ev.status} · {ev.isFeatured ? 'Featured' : 'Standard'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(ev.id)}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg text-slate-200 hover:border-indigo-500 shrink-0 cursor-pointer"
                        >
                          {ev.isFeatured ? 'Unfeature' : 'Feature'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#121826] border border-slate-800 rounded-xl p-6">
                  <h2 className="text-base font-semibold text-white mb-4">Add Event Category</h2>
                  <form onSubmit={handleCreateCategory} className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <input
                        required
                        placeholder="Category name"
                        value={catForm.name}
                        onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                        className="col-span-2 px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                      />
                      <input
                        type="color"
                        value={catForm.color}
                        onChange={(e) => setCatForm({ ...catForm, color: e.target.value })}
                        className="w-full h-10 p-1 bg-[#0B0F19] border border-slate-800 rounded-lg cursor-pointer"
                      />
                    </div>
                    <input
                      placeholder="Short description"
                      value={catForm.description}
                      onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                    >
                      Add Category
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {activePass && (
        <EntryPassModal registration={activePass} user={user} onClose={() => setActivePass(null)} />
      )}
    </div>
  );
}
