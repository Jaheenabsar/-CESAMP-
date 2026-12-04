import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Search,
  Ticket,
  User as UserIcon,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './api';
import { Dashboards } from './components/Dashboards';
import { EntryPassModal } from './components/EntryPassModal';
import { AppView, Navbar } from './components/Navbar';
import {
  CampusEvent,
  Category,
  FeedbackItem,
  NotificationItem,
  Registration,
  Role,
  User,
} from './types';

const DEMO_ACCOUNTS: Array<{ email: string; label: string }> = [
  { email: 'admin@college.edu', label: 'Admin' },
  { email: 'faculty@college.edu', label: 'Faculty' },
  { email: 'organizer@college.edu', label: 'Organizer' },
  { email: 'participant@college.edu', label: 'Participant' },
  { email: 'judge@college.edu', label: 'Judge' },
];

const REGISTER_ROLES: Array<{ value: Exclude<Role, 'admin'>; title: string; desc: string }> = [
  { value: 'participant', title: 'Participant', desc: 'Browse & register for events' },
  { value: 'organizer', title: 'Organizer', desc: 'Create & manage events' },
  { value: 'faculty', title: 'Faculty', desc: 'Coordinate & approve events' },
  { value: 'judge', title: 'Judge', desc: 'Evaluate competitions' },
];

const DEPARTMENTS = [
  'Computer Science',
  'Electronics',
  'Mechanical',
  'Civil',
  'Electrical',
  'Information Technology',
  'Business Administration',
  'Arts & Humanities',
  'Other',
];

function EventImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 flex items-center justify-center text-slate-300 text-sm font-semibold px-4 text-center ${className || ''}`}
      >
        {alt}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<User | null>(null);

  // Overview state
  const [featured, setFeatured] = useState<CampusEvent[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [gallery, setGallery] = useState<string[]>([]);
  const [overviewStats, setOverviewStats] = useState({
    activeEvents: 0,
    participants: 0,
    categories: 0,
    registrations: 0,
  });

  // Browse events state
  const [eventsList, setEventsList] = useState<CampusEvent[]>([]);
  const [filterCat, setFilterCat] = useState<number>(0);
  const [filterType, setFilterType] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Event detail state
  const [selectedEvent, setSelectedEvent] = useState<CampusEvent | null>(null);
  const [myRegistration, setMyRegistration] = useState<Registration | null>(null);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [fbRating, setFbRating] = useState(5);
  const [fbComments, setFbComments] = useState('');
  const [activePass, setActivePass] = useState<Registration | null>(null);
  const [detailMsg, setDetailMsg] = useState('');
  const [detailErr, setDetailErr] = useState('');

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Auth forms
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    department: '',
    role: 'participant' as Exclude<Role, 'admin'>,
  });

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<{
        featured: CampusEvent[];
        categories: Category[];
        gallery: string[];
        stats: { activeEvents: number; participants: number; categories: number; registrations: number };
      }>('/api/overview');
      setFeatured(data.featured);
      setCategories(data.categories);
      setGallery(data.gallery);
      setOverviewStats(data.stats);
    } catch {
      // Initial load handled cleanly
    }
  }, []);

  const loadEvents = useCallback(async (cat = filterCat, type = filterType, q = searchQuery) => {
    const params = new URLSearchParams();
    if (cat) params.set('cat', String(cat));
    if (type) params.set('type', type);
    if (q) params.set('q', q);
    const data = await apiRequest<{ events: CampusEvent[]; categories: Category[] }>(
      `/api/events?${params.toString()}`,
    );
    setEventsList(data.events);
    setCategories(data.categories);
  }, [filterCat, filterType, searchQuery]);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    loadEvents(0, '', '');
  }, [loadOverview, loadEvents]);

  const openEventDetail = async (eventId: number) => {
    setDetailMsg('');
    setDetailErr('');
    try {
      const data = await apiRequest<{
        event: CampusEvent;
        myRegistration: Registration | null;
        feedbacks: FeedbackItem[];
      }>(`/api/events/${eventId}`);
      setSelectedEvent(data.event);
      setMyRegistration(data.myRegistration);
      setFeedbacks(data.feedbacks);
      setView('detail');
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Unable to load event');
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    try {
      const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(data.token);
      setUser(data.user);
      await loadNotifications();
      setView('dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleRegisterUser = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (regForm.password !== regForm.confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    try {
      const data = await apiRequest<{ message: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(regForm),
      });
      setAuthSuccess(data.message);
      setRegForm({
        fullName: '',
        email: '',
        password: '',
        confirmPassword: '',
        phone: '',
        department: '',
        role: 'participant',
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    setView('home');
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/mark-read', { method: 'POST' });
    loadNotifications();
  };

  const handleEventRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setDetailErr('');
    setDetailMsg('');
    try {
      const data = await apiRequest<{ registration: Registration }>(`/api/events/${selectedEvent.id}/register`, {
        method: 'POST',
        body: JSON.stringify({ teamName: teamNameInput, paymentRef: paymentRefInput }),
      });
      setMyRegistration({
        ...data.registration,
        eventTitle: selectedEvent.title,
        eventDate: selectedEvent.eventDate,
        eventTime: selectedEvent.eventTime,
        venue: selectedEvent.venue,
      });
      setDetailMsg(`Pass ${data.registration.regNumber} issued.`);
      setTeamNameInput('');
      setPaymentRefInput('');
      loadNotifications();
      openEventDetail(selectedEvent.id);
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setDetailErr('');
    try {
      const data = await apiRequest<{ feedback: FeedbackItem }>(`/api/events/${selectedEvent.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: fbRating, comments: fbComments }),
      });
      setFeedbacks((prev) => [data.feedback, ...prev]);
      setFbComments('');
      setDetailMsg('Feedback recorded.');
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Unable to submit feedback');
    }
  };

  const navigate = (next: AppView) => {
    setAuthError('');
    setAuthSuccess('');
    setView(next);
    if (next === 'events') {
      loadEvents(filterCat, filterType, searchQuery);
    } else if (next === 'home') {
      loadOverview();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      <Navbar
        view={view}
        user={user}
        notifications={notifications}
        unreadCount={unreadCount}
        onNavigate={navigate}
        onMarkAllRead={handleMarkAllRead}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {/* HOME VIEW */}
        {view === 'home' && (
          <div>
            <section className="border-b border-slate-800/80 bg-[#0B0F19]">
              <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-7 flex flex-col justify-center">
                  <div className="text-xs font-medium text-emerald-400 mb-3">
                    Campus Event & Activity Management
                  </div>
                  <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                    Your campus events, passes, and judging in one system.
                  </h1>
                  <p className="text-base text-slate-400 mt-5 max-w-xl leading-relaxed">
                    Discover upcoming hackathons, cultural fests, workshops, and athletics meets. Register in seconds,
                    manage team rosters, and review competition results across every campus role.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 mt-8">
                    <button
                      type="button"
                      onClick={() => navigate('events')}
                      className="px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Browse Events <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(user ? 'dashboard' : 'register')}
                      className="px-6 py-3 text-sm font-medium text-slate-200 border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {user ? 'Open Workspace' : 'Create Account'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-800 bg-[#121826]">
                  <EventImage
                    src="/assets/aistudio/techfest1_64892a0d.jpg"
                    alt="Campus Tech Fest Main Stage"
                    className="w-full h-64 lg:h-full object-cover"
                  />
                </div>
              </div>

              <div className="max-w-7xl mx-auto px-6 pb-12">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {overviewStats.activeEvents}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Active Events</div>
                  </div>
                  <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {overviewStats.participants}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Approved Participants</div>
                  </div>
                  <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {overviewStats.categories}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Event Categories</div>
                  </div>
                  <div className="bg-[#121826] border border-slate-800 rounded-xl p-5">
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-emerald-400">
                      {overviewStats.registrations}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Issued Entry Passes</div>
                  </div>
                </div>
              </div>
            </section>

            {/* CATEGORIES */}
            <section className="max-w-7xl mx-auto px-6 py-14">
              <div className="flex items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-white">Browse by Category</h2>
                  <p className="text-sm text-slate-400 mt-1">Select a track to filter active campus events.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setFilterCat(cat.id);
                      setView('events');
                      loadEvents(cat.id, filterType, searchQuery);
                    }}
                    className="text-left bg-[#121826] border border-slate-800 hover:border-indigo-500/60 rounded-xl p-4 transition-colors cursor-pointer"
                  >
                    <div
                      className="w-2.5 h-2.5 rounded-sm mb-3"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="text-sm font-semibold text-white">{cat.name}</div>
                    <div className="text-xs text-slate-400 mt-1 line-clamp-2">{cat.description}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* FEATURED EVENTS */}
            <section className="max-w-7xl mx-auto px-6 pb-16">
              <div className="flex items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-white">Featured Events</h2>
                  <p className="text-sm text-slate-400 mt-1">Highlighted competitions and campus gatherings.</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('events')}
                  className="text-sm font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View all events
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {featured.map((ev) => (
                  <article
                    key={ev.id}
                    onClick={() => openEventDetail(ev.id)}
                    className="group bg-[#121826] border border-slate-800 hover:border-indigo-500/60 rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="h-44 overflow-hidden bg-slate-900">
                      <EventImage
                        src={ev.image}
                        alt={ev.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="text-xs text-slate-400">
                        <span>{ev.categoryName}</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono-num">{ev.fees > 0 ? `₹${ev.fees}` : 'Free'}</span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1.5 group-hover:text-indigo-300 transition-colors">
                        {ev.title}
                      </h3>
                      <p className="text-sm text-slate-400 mt-2 line-clamp-2 flex-1">{ev.description}</p>
                      <div className="mt-4 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                        <span className="font-mono-num">{ev.eventDate} · {ev.venue}</span>
                        <span className="font-semibold text-indigo-400">Details</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* CAMPUS GALLERY */}
            <section className="border-t border-slate-800/80 bg-[#0E1320] py-12">
              <div className="max-w-7xl mx-auto px-6">
                <h2 className="text-lg font-semibold text-white mb-5">Campus Venues & Moments</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {gallery.slice(0, 8).map((img, i) => (
                    <div key={i} className="h-28 rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                      <EventImage
                        src={img}
                        alt={`Campus venue ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* BROWSE EVENTS VIEW */}
        {view === 'events' && (
          <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <div className="border-b border-slate-800 pb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-white">Browse Events</h1>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadEvents(filterCat, filterType, searchQuery);
                }}
                className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3"
              >
                <div className="md:col-span-6 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Search title, venue, or description..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#121826] border border-slate-800 rounded-lg text-white"
                  />
                </div>
                <select
                  value={filterCat}
                  onChange={(e) => {
                    const nextCat = Number(e.target.value);
                    setFilterCat(nextCat);
                    loadEvents(nextCat, filterType, searchQuery);
                  }}
                  className="md:col-span-3 px-3.5 py-2.5 text-sm bg-[#121826] border border-slate-800 rounded-lg text-white"
                >
                  <option value={0}>All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setFilterType(nextType);
                    loadEvents(filterCat, nextType, searchQuery);
                  }}
                  className="md:col-span-2 px-3.5 py-2.5 text-sm bg-[#121826] border border-slate-800 rounded-lg text-white"
                >
                  <option value="">All Types</option>
                  {['technical', 'cultural', 'sports', 'workshop', 'seminar', 'hackathon'].map((t) => (
                    <option key={t} value={t}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="md:col-span-1 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                >
                  Filter
                </button>
              </form>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono-num">{eventsList.length} event(s) found</span>
              {(filterCat !== 0 || filterType !== '' || searchQuery !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCat(0);
                    setFilterType('');
                    setSearchQuery('');
                    loadEvents(0, '', '');
                  }}
                  className="text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>

            {eventsList.length === 0 ? (
              <div className="bg-[#121826] border border-slate-800 rounded-xl p-12 text-center">
                <p className="text-base font-medium text-white">No events match your filters</p>
                <p className="text-sm text-slate-400 mt-1">Reset filters to view all active semester events.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {eventsList.map((ev) => (
                  <article
                    key={ev.id}
                    onClick={() => openEventDetail(ev.id)}
                    className="group bg-[#121826] border border-slate-800 hover:border-indigo-500/60 rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="h-44 overflow-hidden bg-slate-900">
                      <EventImage src={ev.image} alt={ev.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="text-xs text-slate-400">
                        <span>{ev.categoryName}</span>
                        <span className="mx-1.5">·</span>
                        <span className="capitalize">{ev.eventType}</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono-num">{ev.fees > 0 ? `₹${ev.fees}` : 'Free'}</span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1.5 group-hover:text-indigo-300">
                        {ev.title}
                      </h3>
                      <p className="text-sm text-slate-400 mt-2 line-clamp-2 flex-1">{ev.description}</p>
                      <div className="mt-4 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono-num">
                        <span>{ev.eventDate} · {ev.venue}</span>
                        <span>{ev.regCount || 0}/{ev.maxParticipants}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* EVENT DETAIL VIEW */}
        {view === 'detail' && selectedEvent && (
          <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
            <button
              type="button"
              onClick={() => navigate('events')}
              className="text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Back to all events
            </button>

            <div className="bg-[#121826] border border-slate-800 rounded-2xl overflow-hidden">
              <div className="h-72 bg-slate-900">
                <EventImage src={selectedEvent.image} alt={selectedEvent.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-6 sm:p-8 space-y-5">
                <div className="text-xs text-indigo-400 font-medium">
                  {selectedEvent.categoryName} · {selectedEvent.eventType}
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">{selectedEvent.title}</h1>
                <div className="flex flex-wrap gap-6 text-sm text-slate-300">
                  <span className="inline-flex items-center gap-2 font-mono-num">
                    <Calendar className="w-4 h-4 text-slate-400" /> {selectedEvent.eventDate} {selectedEvent.eventTime}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-400" /> {selectedEvent.venue}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <UserIcon className="w-4 h-4 text-slate-400" /> {selectedEvent.organizerName}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{selectedEvent.description}</p>

                {(selectedEvent.rules || selectedEvent.prizes) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
                    {selectedEvent.rules && (
                      <div>
                        <div className="text-xs font-semibold text-slate-400 mb-1">Rules</div>
                        <p className="text-sm text-slate-300">{selectedEvent.rules}</p>
                      </div>
                    )}
                    {selectedEvent.prizes && (
                      <div>
                        <div className="text-xs font-semibold text-slate-400 mb-1">Prizes & Recognition</div>
                        <p className="text-sm text-slate-300">{selectedEvent.prizes}</p>
                      </div>
                    )}
                  </div>
                )}

                {detailErr && (
                  <div className="px-4 py-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">
                    {detailErr}
                  </div>
                )}
                {detailMsg && (
                  <div className="px-4 py-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-sm text-emerald-300">
                    {detailMsg}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-mono-num text-xl font-bold text-emerald-400">
                      {selectedEvent.fees > 0 ? `₹${selectedEvent.fees}` : 'FREE'}
                    </div>
                    <div className="font-mono-num text-xs text-slate-400">
                      {selectedEvent.regCount || 0} / {selectedEvent.maxParticipants} spots filled
                    </div>
                  </div>

                  {myRegistration ? (
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Registered ({myRegistration.status})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActivePass(myRegistration)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                      >
                        <Ticket className="w-4 h-4" /> View Entry Pass
                      </button>
                    </div>
                  ) : user ? (
                    <form onSubmit={handleEventRegister} className="flex flex-wrap items-center gap-2">
                      {selectedEvent.teamEvent && (
                        <input
                          placeholder="Team name (optional)"
                          value={teamNameInput}
                          onChange={(e) => setTeamNameInput(e.target.value)}
                          className="px-3 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                        />
                      )}
                      {selectedEvent.fees > 0 && (
                        <input
                          required
                          placeholder="UPI / Payment Ref"
                          value={paymentRefInput}
                          onChange={(e) => setPaymentRefInput(e.target.value)}
                          className="px-3 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                        />
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                      >
                        Confirm Registration
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('login')}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                    >
                      Sign In to Register
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* FEEDBACK */}
            <div className="bg-[#121826] border border-slate-800 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-semibold text-white">Event Feedback</h2>
              {user && (
                <form onSubmit={handleFeedbackSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <select
                    value={fbRating}
                    onChange={(e) => setFbRating(Number(e.target.value))}
                    className="px-3 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    <option value={5}>5 / 5 Excellent</option>
                    <option value={4}>4 / 5 Good</option>
                    <option value={3}>3 / 5 Average</option>
                    <option value={2}>2 / 5 Fair</option>
                    <option value={1}>1 / 5 Poor</option>
                  </select>
                  <input
                    required
                    placeholder="Share your feedback..."
                    value={fbComments}
                    onChange={(e) => setFbComments(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold text-white border border-slate-700 hover:border-indigo-500 rounded-lg cursor-pointer"
                  >
                    Submit
                  </button>
                </form>
              )}
              <div className="divide-y divide-slate-800">
                {feedbacks.length === 0 ? (
                  <p className="text-sm text-slate-400">No feedback entries yet.</p>
                ) : (
                  feedbacks.map((fb) => (
                    <div key={fb.id} className="py-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-white">{fb.authorName}</span>
                        <span className="font-mono-num text-xs text-amber-400">{fb.rating} / 5</span>
                      </div>
                      <p className="text-sm text-slate-400 mt-1">{fb.comments}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* LOGIN VIEW */}
        {view === 'login' && (
          <div className="max-w-md mx-auto px-6 py-14 space-y-6">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-white">Sign in to CESAMP</h1>
              <p className="text-sm text-slate-400 mt-1">Access your role dashboard and digital passes.</p>
            </div>

            <div className="bg-[#121826] border border-slate-800 rounded-2xl p-6 space-y-4">
              {authError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {authError}
                </div>
              )}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Email Address</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                >
                  Sign In
                </button>
              </form>
              <p className="text-center text-xs text-slate-400 pt-2">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => navigate('register')}
                  className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                >
                  Create an account
                </button>
              </p>
            </div>

            <div className="bg-[#121826] border border-slate-800 rounded-2xl p-5">
              <div className="text-xs font-medium text-slate-400 mb-3">
                Demo Accounts (password: <span className="font-mono-num text-slate-200">password</span>)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((demo) => (
                  <button
                    key={demo.email}
                    type="button"
                    onClick={() => {
                      setLoginEmail(demo.email);
                      setLoginPassword('password');
                    }}
                    className="text-left p-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 hover:border-indigo-500/60 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-white">{demo.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{demo.email}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* REGISTER VIEW */}
        {view === 'register' && (
          <div className="max-w-lg mx-auto px-6 py-12 space-y-6">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-white">Create Account</h1>
              <p className="text-sm text-slate-400 mt-1">Join CESAMP as a participant, organizer, faculty, or judge.</p>
            </div>

            <div className="bg-[#121826] border border-slate-800 rounded-2xl p-6 space-y-4">
              {authError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {authError}
                </div>
              )}
              {authSuccess && (
                <div className="px-3.5 py-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-300 space-y-2">
                  <div>{authSuccess}</div>
                  <button
                    type="button"
                    onClick={() => navigate('login')}
                    className="text-white underline font-medium cursor-pointer"
                  >
                    Go to Sign In
                  </button>
                </div>
              )}
              <form onSubmit={handleRegisterUser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-400 mb-1">Full Name</label>
                    <input
                      required
                      value={regForm.fullName}
                      onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-400 mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={regForm.email}
                      onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Password</label>
                    <input
                      type="password"
                      required
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Confirm Password</label>
                    <input
                      type="password"
                      required
                      value={regForm.confirmPassword}
                      onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Phone</label>
                    <input
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Department</label>
                    <select
                      value={regForm.department}
                      onChange={(e) => setRegForm({ ...regForm, department: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                    >
                      <option value="">Select Department</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">Role</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {REGISTER_ROLES.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setRegForm({ ...regForm, role: r.value })}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          regForm.role === r.value
                            ? 'border-indigo-500 bg-indigo-600/15'
                            : 'border-slate-800 bg-[#0B0F19]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{r.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{r.desc}</div>
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Organizer, faculty, and judge accounts require admin approval before sign-in.
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
                >
                  Create Account
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ROLE WORKSPACE */}
        {view === 'dashboard' && user && (
          <Dashboards
            user={user}
            onOpenEvent={openEventDetail}
            onBrowseEvents={() => navigate('events')}
          />
        )}

        {/* NOTIFICATIONS VIEW */}
        {view === 'notifications' && user && (
          <div className="max-w-3xl mx-auto px-6 py-8 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h1 className="text-2xl font-bold text-white">Notifications</h1>
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg text-slate-200 hover:border-indigo-500 cursor-pointer"
              >
                Mark All Read
              </button>
            </div>
            <div className="bg-[#121826] border border-slate-800 rounded-xl divide-y divide-slate-800">
              {notifications.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">You are all caught up.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className={`text-sm ${n.isRead ? 'font-medium text-slate-200' : 'font-semibold text-white'}`}>
                        {n.title}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{n.message}</p>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-500 shrink-0">
                      {n.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </main>

      <footer className="no-print border-t border-slate-800/80 bg-[#0B0F19] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>CESAMP · College Event Management System</div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => navigate('events')} className="hover:text-white cursor-pointer">
              Events
            </button>
            <button type="button" onClick={() => navigate('register')} className="hover:text-white cursor-pointer">
              Register
            </button>
            <button type="button" onClick={() => navigate('login')} className="hover:text-white cursor-pointer">
              Sign In
            </button>
          </div>
        </div>
      </footer>

      {activePass && user && (
        <EntryPassModal registration={activePass} user={user} onClose={() => setActivePass(null)} />
      )}
    </div>
  );
}
