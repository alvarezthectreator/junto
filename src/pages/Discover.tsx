import { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bookmark, ChevronDown, Loader2, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { EventCard } from '../components/EventCard';
import { type EventDetailData } from './EventDetail';
import { discoverEvents, toEventDetail } from '../data/discoverEvents';
import * as API from '../services/api';
import { DiscoverSocket } from '../services/discoverSocket';
import type { DiscoverEventSeed } from '../data/discoverEvents';
import { dedupeFeedEvents } from '../utils/eventFeed';

interface DiscoverProps {
  onNavigate?: (page: string) => void;
  onOpenEvent?: (event: EventDetailData) => void;
  currentUser?: any;
  selectedLocation?: string;
}

type FeedEvent = DiscoverEventSeed & {
  location_city?: string;
  event_date?: string;
  event_time?: string;
  max_guests?: number;
  host_id?: string;
  billing_tier?: number;
  host_fee?: number;
  guest_fee?: number;
  created_at?: string;
  status?: string;
  title?: string;
};

const storedEventsKey = 'junto-created-events';
const deletedEventsKey = 'junto-deleted-events';
const savedEventsKey = 'junto-saved-events';
const likedEventsKey = 'junto-liked-events';
const fallbackCoverImage = 'https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=800';
const cityOptions = ['All cities', 'Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Accra', 'Nairobi'];

function resolvePersonName(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    const name = String(value || '').trim();
    if (name && !name.includes('@') && !name.toLowerCase().startsWith('http')) {
      return name;
    }
  }
  return 'Host';
}

function parseEventDateTime(eventDate?: string, eventTime?: string) {
  if (!eventDate) return null;

  const normalizedDate = eventDate.includes('T') ? eventDate.split('T')[0] : eventDate;
  const normalizedTime = eventTime || '23:59';
  const [year, month, day] = normalizedDate.split('-').map(Number);
  const [hour, minute] = normalizedTime.split(':').map(Number);

  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day, hour || 0, minute || 0, 0, 0);
}

function isEventExpired(eventDate?: string, eventTime?: string, status?: string) {
  if (status === 'cancelled') return true;
  if (status === 'completed') return true;

  const eventDateTime = parseEventDateTime(eventDate, eventTime);
  if (!eventDateTime) return false;

  return eventDateTime.getTime() < Date.now();
}

function formatDateForInput(eventDate?: string) {
  if (!eventDate) return '';
  return eventDate.includes('T') ? eventDate.split('T')[0] : eventDate;
}

function normalizeEventSignature(event: {
  host_id?: string;
  title?: string;
  event_date?: string;
  event_time?: string;
  location_city?: string;
}) {
  return [
    (event.host_id || '').trim().toLowerCase(),
    (event.title || '').trim().toLowerCase(),
    formatDateForInput(event.event_date || '').trim(),
    (event.event_time || '').trim(),
    (event.location_city || '').trim().toLowerCase(),
  ].join('|');
}

function readDeletedEventSignatures(): Set<string> {
  try {
    const deletedStored = localStorage.getItem(deletedEventsKey);
    if (!deletedStored) {
      return new Set();
    }

    const parsed = JSON.parse(deletedStored);
    if (!Array.isArray(parsed)) {
      return new Set();
    }

    return new Set(
      parsed.map((entry: any) => {
        if (typeof entry === 'string' || typeof entry === 'number') {
          return String(entry);
        }

        return normalizeEventSignature({
          host_id: entry?.host_id,
          title: entry?.title,
          event_date: entry?.event_date,
          event_time: entry?.event_time,
          location_city: entry?.location_city,
        });
      })
    );
  } catch {
    return new Set();
  }
}

function loadStoredCreatedEvents(): FeedEvent[] {
  try {
    const stored = localStorage.getItem(storedEventsKey);
    const parsed = stored ? JSON.parse(stored) : [];
    const deletedSignatures = readDeletedEventSignatures();
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((event: any) => {
        const eventSignature = normalizeEventSignature(event);
        return !deletedSignatures.has(String(event.id)) && !deletedSignatures.has(eventSignature);
      })
      .map((event: any, index: number) => {
        const userName = resolvePersonName(event.userName, event.display_name, event.full_name);
        return {
      id: event.id || `local-${index}`,
      userInitial: event.userInitial || userName.charAt(0).toUpperCase(),
      userName,
      actionText: event.actionText || event.title || 'host a hangout',
      emoji: event.emoji || '🎉',
      description: event.description || '',
      date: event.date || event.event_date || new Date().toISOString().split('T')[0],
      audience: event.audience || 'Open to all',
      interestedCount: event.interestedCount || event.max_guests || 0,
      isVerified: event.isVerified ?? true,
      reliabilityScore: event.reliabilityScore ?? 100,
      averageRating: event.averageRating ?? 5,
      reviewCount: event.reviewCount ?? 0,
      accentColor: event.accentColor || 'bg-[#F59E0B]',
      audienceColor: event.audienceColor || 'bg-emerald-500/10 text-emerald-400',
      coverImage: event.coverImage || event.cover_photo_url || fallbackCoverImage,
      coords: event.coords || [3.4219, 6.4281],
      location_city: event.location_city || 'Lagos',
      event_date: event.event_date || event.date,
      event_time: event.event_time || '18:00',
      max_guests: event.max_guests || 0,
      host_id: event.host_id || '',
      billing_tier: event.billing_tier || 1,
      host_fee: event.host_fee || 0,
      guest_fee: event.guest_fee || 0,
      created_at: event.created_at || new Date().toISOString(),
      status: event.status || 'active',
      title: event.title || `${userName}'s ${event.actionText || 'event'}`,
        };
      });
  } catch (error) {
    console.error('Failed to load locally created events:', error);
    return [];
  }
}

function toFeedEventFromApi(event: API.Event, index: number): FeedEvent {
  const hostName = resolvePersonName((event as any).display_name, (event as any).full_name, event.profile_id);
  const actionText = event.title || 'host a hangout';
  return {
    id: event.id,
    userInitial: hostName.charAt(0).toUpperCase(),
    userName: hostName,
    actionText,
    emoji: '🎉',
    description: event.description || `${event.location_city || 'Nearby'} · ${event.event_date || ''}`.trim(),
    date: event.event_date || new Date().toISOString().split('T')[0],
    audience: 'Open to all',
    interestedCount: event.max_guests || 0,
    isVerified: true,
    reliabilityScore: 100,
    averageRating: 5,
    reviewCount: 0,
    accentColor: 'bg-[#F59E0B]',
    audienceColor: 'bg-emerald-500/10 text-emerald-400',
    coverImage: event.cover_photo_url || event.coverImage || fallbackCoverImage,
    coords: [3.4219 + (index * 0.01), 6.4281 + (index * 0.01)],
    location_city: event.location_city,
    event_date: event.event_date,
    event_time: event.event_time,
    max_guests: event.max_guests,
    host_id: event.host_id,
    billing_tier: event.billing_tier,
    host_fee: event.host_fee,
    guest_fee: event.guest_fee,
    created_at: event.created_at,
    status: (event as any).status || 'active',
    title: event.title,
  };
}

function toFeedEventFromSeed(event: DiscoverEventSeed): FeedEvent {
  return {
    ...event,
    location_city: 'Lagos',
    event_date: event.date,
    event_time: '18:00',
    max_guests: event.interestedCount,
    host_id: event.id,
    billing_tier: 1,
    host_fee: 0,
    guest_fee: 0,
    created_at: new Date().toISOString(),
    status: 'active',
    title: `${event.userName}'s ${event.actionText}`,
  };
}

export function Discover({ onOpenEvent, currentUser, selectedLocation = 'Lagos' }: DiscoverProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [activeFilter, setActiveFilter] = useState('All plans');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'trending'>('recent');
  const [savedEventIds, setSavedEventIds] = useState<string[]>([]);
  const [likedEventIds, setLikedEventIds] = useState<string[]>([]);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [apiEvents, setApiEvents] = useState<API.Event[]>([]);
  const [useBackend, setUseBackend] = useState(true);
  const [localEvents, setLocalEvents] = useState<FeedEvent[]>([]);
  const [displayLimit, setDisplayLimit] = useState(12);
  const [showProfilePrompt, setShowProfilePrompt] = useState(false);
  const [selectedCity, setSelectedCity] = useState(selectedLocation || currentUser?.city || 'All cities');
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [feedNotice, setFeedNotice] = useState('');
  const [applyingEventId, setApplyingEventId] = useState<string | null>(null);
  const cityMenuRef = useRef<HTMLDivElement | null>(null);

  const filters = ['All plans', 'Today', 'This week', 'Open to all', 'Women only', 'Men only', 'Trending'];
  const userLikedEventsKey = `${likedEventsKey}-${currentUser?.id || 'guest'}`;

  useEffect(() => {
    try {
      const storedLikes = localStorage.getItem(userLikedEventsKey);
      const parsedLikes = storedLikes ? JSON.parse(storedLikes) : [];
      setLikedEventIds(Array.isArray(parsedLikes) ? parsedLikes.map(String) : []);
    } catch {
      setLikedEventIds([]);
    }
  }, [userLikedEventsKey]);

  useEffect(() => {
    const nextCity = selectedLocation || currentUser?.city || 'All cities';
    setSelectedCity(nextCity);
  }, [selectedLocation, currentUser?.city]);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const response = await API.getEvents({
          city: selectedCity === 'All cities' ? undefined : selectedCity,
        });
        setUseBackend(true);
        setApiEvents(response.events || []);
      } catch (error) {
        console.error('Failed to fetch events:', error);
        // Fall back to mock data if API fails
        setUseBackend(false);
      }
    };

    fetchEvents();
    const refreshInterval = window.setInterval(fetchEvents, 30000);
    return () => window.clearInterval(refreshInterval);
  }, [selectedCity]);

  // Connect to WebSocket for real-time updates
  useEffect(() => {
    const socket = new DiscoverSocket(
      // On event updated
      (eventId) => {
        console.log('🔄 Event updated:', eventId);
        API.getEventById(eventId)
          .then((response) => {
            setApiEvents((prev) => {
              const exists = prev.some((event) => event.id === eventId);
              if (!exists) {
                return [response.event, ...prev];
              }
              return prev.map((event) => (event.id === eventId ? response.event : event));
            });
          })
          .catch((error) => console.error('Failed to fetch updated event:', error));
      },
      // On event created
      (eventId) => {
        console.log('➕ Event created:', eventId);
        API.getEventById(eventId)
          .then((response) => {
            setApiEvents((prev) => {
              const exists = prev.some((event) => event.id === eventId);
              if (exists) {
                return prev.map((event) => (event.id === eventId ? response.event : event));
              }
              return [response.event, ...prev];
            });
          })
          .catch((error) => console.error('Failed to fetch new event:', error));
      },
      // On event deleted
      (eventId) => {
        console.log('❌ Event deleted:', eventId);
        setApiEvents((prev) => prev.filter((event) => event.id !== eventId));
      }
    );

    return () => {
      socket.close();
    };
  }, []);

  useEffect(() => {
    setLocalEvents(loadStoredCreatedEvents());

    const handleStorageUpdate = () => {
      setLocalEvents(loadStoredCreatedEvents());
    };

    window.addEventListener('storage', handleStorageUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, []);

  useEffect(() => {
    if (!currentUser?.id) {
      try {
        const savedStored = localStorage.getItem(savedEventsKey);
        const parsed = savedStored ? JSON.parse(savedStored) : [];
        setSavedEventIds(Array.isArray(parsed) ? parsed.map(String) : []);
      } catch {
        setSavedEventIds([]);
      }
      return;
    }

    const loadSavedEvents = async () => {
      try {
        const response = await API.getSavedEvents(currentUser.id);
        const ids = Array.isArray(response.events) ? response.events.map((event) => String(event.id)) : [];
        setSavedEventIds(ids);
        localStorage.setItem(savedEventsKey, JSON.stringify(ids));
      } catch (error) {
        console.error('Failed to load saved events:', error);
      }
    };

    void loadSavedEvents();
  }, [currentUser?.id]);

  useEffect(() => {
    const shouldPrompt = localStorage.getItem('junto-profile-completion-prompt') === 'true' || Boolean((location.state as any)?.showProfilePrompt);
    if (shouldPrompt) {
      setShowProfilePrompt(true);
      localStorage.removeItem('junto-profile-completion-prompt');
    }
  }, [location.state]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (cityMenuRef.current && !cityMenuRef.current.contains(event.target as Node)) {
        setShowCityMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const events = useMemo<FeedEvent[]>(() => {
    const deletedSignatures = readDeletedEventSignatures();
    const backendEvents = useBackend
      ? apiEvents.map((event, index) => {
          const feedEvent = toFeedEventFromApi(event, index);
          if (event.host_id === currentUser?.id) {
            feedEvent.userName = resolvePersonName(
              (currentUser as any)?.display_name,
              (currentUser as any)?.full_name,
              currentUser?.name,
              currentUser?.username,
            );
            feedEvent.userInitial = feedEvent.userName.charAt(0).toUpperCase();
          }
          return feedEvent;
        })
      : discoverEvents.map(toFeedEventFromSeed);

    const deduped = dedupeFeedEvents([...backendEvents, ...localEvents], deletedSignatures);
    return deduped
      .filter((event: FeedEvent) => !deletedSignatures.has(String(event.id)) && !deletedSignatures.has(normalizeEventSignature(event)))
      .sort((a: FeedEvent, b: FeedEvent) => {
        const aExpired = isEventExpired(a.event_date, a.event_time, a.status);
        const bExpired = isEventExpired(b.event_date, b.event_time, b.status);
        return aExpired === bExpired ? 0 : aExpired ? 1 : -1;
      });
  }, [apiEvents, localEvents, useBackend, currentUser?.id, currentUser?.name, currentUser?.username]);

  let filteredEvents = events.filter((event) => {
    const eventDateTime = parseEventDateTime(event.event_date || event.date, event.event_time);
    const today = new Date();
    const matchesToday = eventDateTime
      ? eventDateTime.toDateString() === today.toDateString()
      : /today|tonight/i.test(String(event.date || ''));
    const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const matchesThisWeek = eventDateTime
      ? eventDateTime >= weekStart && eventDateTime < weekEnd
      : /this week/i.test(String(event.date || ''));
    const audience = String(event.audience || '').toLowerCase();
    const matchesFilter = activeFilter === 'All plans' ||
      (activeFilter === 'Today' && matchesToday) ||
      (activeFilter === 'This week' && matchesThisWeek) ||
      (activeFilter === 'Open to all' && audience.includes('open')) ||
      (activeFilter === 'Women only' && (audience.includes('female') || audience.includes('women'))) ||
      (activeFilter === 'Men only' && (audience.includes('male') || audience.includes('men'))) ||
      (activeFilter === 'Trending' && Number(event.interestedCount || 0) >= 7);
    const matchesCity = selectedCity === 'All cities' ||
      String(event.location_city || event.locationCity || '').toLowerCase() === selectedCity.toLowerCase();
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const matchesSearch = !normalizedSearch || [event.title, event.userName, event.actionText, event.description, event.location_city]
      .some((value) => String(value || '').toLowerCase().includes(normalizedSearch));
    const matchesSaved = !showSavedOnly || savedEventIds.includes(event.id);
    return matchesFilter && matchesCity && matchesSearch && matchesSaved;
  });

  filteredEvents = [...filteredEvents].sort((a, b) => {
    const aExpired = isEventExpired(a.event_date, a.event_time, a.status);
    const bExpired = isEventExpired(b.event_date, b.event_time, b.status);
    if (aExpired !== bExpired) return aExpired ? 1 : -1;
    if (sortBy === 'trending') return (b.interestedCount || 0) - (a.interestedCount || 0);
    return 0;
  });

  useEffect(() => {
    setDisplayLimit(12);
  }, [searchTerm, activeFilter, showSavedOnly, selectedCity, sortBy]);

  const displayedEvents = filteredEvents;
  const visibleEvents = displayedEvents.slice(0, displayLimit);

  useEffect(() => {
    if (displayedEvents.length <= displayLimit) return;
    const node = loadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setDisplayLimit((previous) => Math.min(previous + 12, displayedEvents.length));
      }
    }, { rootMargin: '240px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [displayedEvents.length, displayLimit]);

  const openEventDetail = (event: FeedEvent, index: number) => {
    let detailEvent: EventDetailData;

    if (event.userName && event.actionText && event.coords) {
      detailEvent = {
        id: event.id,
        host_id: event.host_id,
        title: `${event.userName}'s ${event.actionText}`,
        host: {
          name: event.userName,
          avatar: event.userInitial,
          reliabilityScore: event.reliabilityScore,
          isVerified: event.isVerified,
          reviews: event.reviewCount,
          averageRating: event.averageRating,
        },
        category: 'Social',
        date: event.event_date || event.date,
        time: event.event_time || '18:00',
        location: event.location_city || 'Lagos',
        description: event.description,
        billingTier: 'HOST_ME',
        genderFilter: 'Everyone',
        interested: event.interestedCount,
        spots: `${event.max_guests || 0} spots`,
        totalSpots: event.max_guests || 0,
        currentAttendees: Math.max((event.max_guests || 0) - 1, 0),
        estimatedCost: 'Free',
        duration: '2 hours',
        ageRestriction: '18+',
        rules: ['Be respectful', 'Keep it friendly'],
        media: {
          venue: [event.coverImage],
          host: [event.userInitial],
        },
        coords: event.coords,
      };
    } else {
      detailEvent = toEventDetail(event as any, index);
    }

    onOpenEvent?.(detailEvent);
    navigate(`/event/${detailEvent.id}`, { state: { event: detailEvent } });
  };

  const handleInterested = async (event: FeedEvent, index: number) => {
    if (applyingEventId === event.id) {
      return;
    }

    if (currentUser?.id) {
      setApplyingEventId(event.id);
      try {
        await API.applyToEvent(currentUser.id, event.id, `Interested in ${event.title || event.actionText}`);
        setFeedNotice('Interest sent to host');
        window.setTimeout(() => setFeedNotice(''), 2500);
      } catch (error) {
        console.error('Failed to submit interest:', error);
        setFeedNotice('Could not send interest right now');
        window.setTimeout(() => setFeedNotice(''), 2500);
      } finally {
        setApplyingEventId(null);
      }
    }

    openEventDetail(event, index);
  };

  const toggleEventLike = (eventId: string) => {
    const nextLikedIds = likedEventIds.includes(eventId)
      ? likedEventIds.filter((id) => id !== eventId)
      : [...likedEventIds, eventId];
    setLikedEventIds(nextLikedIds);
    localStorage.setItem(userLikedEventsKey, JSON.stringify(nextLikedIds));
  };


  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 10
      }}
      animate={{
        opacity: 1,
        y: 0
      }}
      transition={{
        duration: 0.8
      }}>
      {showProfilePrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121218] p-6 shadow-[0_30px_100px_rgba(0,0,0,0.55)]"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-orange-300/80">
              Profile setup
            </p>
            <h3 className="mt-3 text-2xl font-bold text-white">Finish your profile</h3>
            <p className="mt-3 text-sm leading-6 text-gray-300">
              Your interests and location are set. Head to your profile to add your photo, bio, and any other details you want people to see.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => {
                  setShowProfilePrompt(false);
                  navigate('/profile', { state: { startEditing: true } });
                }}
                className="rounded-full bg-gradient-to-r from-[#FCD34D] to-[#F59E0B] px-5 py-3 text-sm font-bold text-black transition-opacity hover:opacity-95"
              >
                Go to Profile
              </button>
              <button
                onClick={() => setShowProfilePrompt(false)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-gray-200 transition-colors hover:bg-white/[0.08]"
              >
                Maybe later
              </button>
            </div>
          </motion.div>
        </div>
      )}
      
      <div className="min-h-screen scroll-smooth bg-[#0A1118] px-4 pb-24 pt-6 text-[#EAF1F8] sm:px-6 lg:px-8">
        <section className="mx-auto max-w-[1040px]">
          <motion.header
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="mb-6 flex flex-wrap items-end justify-between gap-4"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">Find your next plan</p>
              <h1 className="mt-1 text-3xl font-bold text-white sm:text-4xl">Discover</h1>
              <p className="mt-2 text-sm text-slate-400">Good plans are better with good company.</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              {displayedEvents.length} {displayedEvents.length === 1 ? 'plan' : 'plans'}
            </div>
          </motion.header>



        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#26384B] bg-[#121D29] px-4 py-3 text-slate-400 transition focus-within:border-sky-400/60 focus-within:ring-2 focus-within:ring-sky-400/10">
            <Search size={18} className="shrink-0 text-sky-300" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search plans, places, or people"
              aria-label="Search plans"
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            />
            {searchTerm && <button type="button" onClick={() => setSearchTerm('')} className="text-xs text-slate-400 hover:text-white" aria-label="Clear search">Clear</button>}
          </label>

          <div ref={cityMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowCityMenu((previous) => !previous)}
              className="flex h-full min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-[#26384B] bg-[#121D29] px-4 text-sm font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-[#172636] sm:min-w-40"
            >
              <span className="flex items-center gap-2"><SlidersHorizontal size={16} className="text-sky-300" />{selectedCity}</span>
              <ChevronDown size={16} className={`transition-transform ${showCityMenu ? 'rotate-180' : ''}`} />
            </button>
            {showCityMenu && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                className="absolute left-0 top-full z-[60] mt-2 w-full min-w-48 overflow-hidden rounded-2xl border border-[#26384B] bg-[#111B26] shadow-[0_18px_48px_rgba(0,0,0,0.45)]"
              >
                {cityOptions.map((option) => {
                  const isActive = selectedCity === option;
                  return (
                    <button key={option} type="button" onClick={() => { setSelectedCity(option); setShowCityMenu(false); }} className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm transition-colors ${isActive ? 'bg-sky-400/10 text-sky-200' : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'}`}>
                      <span>{option}</span>
                      {isActive && <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </div>

          <div className="flex min-h-12 items-center rounded-2xl border border-[#26384B] bg-[#121D29] p-1">
            <label htmlFor="discover-sort" className="sr-only">Sort plans</label>
            <select id="discover-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as 'recent' | 'trending')} className="h-10 w-full cursor-pointer rounded-xl bg-transparent px-3 text-sm text-slate-200 outline-none sm:w-36">
              <option className="bg-[#121D29]" value="recent">Latest</option>
              <option className="bg-[#121D29]" value="trending">Most interested</option>
            </select>
          </div>
        </div>

        <nav className="mb-5 overflow-x-auto border-b border-[#203142] pb-2" aria-label="Discover filters">
          <div className="flex min-w-max items-center gap-1.5">
            {filters.map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <motion.button key={filter} type="button" onClick={() => setActiveFilter(filter)} aria-pressed={isActive} whileHover={{ y: -1, scale: 1.035 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }} className={`relative rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'text-sky-200' : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'}`}>
                  {isActive && <motion.span layoutId="activeFilterBg" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-sky-300" transition={{ type: 'spring', stiffness: 300, damping: 30 }} />}
                  <span className="relative z-10 whitespace-nowrap">{filter}</span>
                </motion.button>
              );
            })}
            <motion.button type="button" aria-pressed={showSavedOnly} onClick={() => setShowSavedOnly((current) => !current)} whileHover={{ y: -1, scale: 1.035 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }} className={`ml-1 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${showSavedOnly ? 'border-sky-300/30 bg-sky-400/10 text-sky-200' : 'border-[#26384B] text-slate-400 hover:bg-white/[0.04] hover:text-white'}`}>
              <Bookmark size={15} className={showSavedOnly ? 'fill-current' : ''} />Saved
            </motion.button>
          </div>
        </nav>

      {feedNotice && (
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs text-emerald-200">
          <Sparkles size={14} />
          <span>{feedNotice}</span>
        </div>
      )}

      <div className="mx-auto flex max-w-[700px] flex-col gap-5 pb-12">
        {visibleEvents.length > 0 ? (
          visibleEvents.map((event, index) => {
            const actualIndex = events.indexOf(event);
            const expired = isEventExpired(event.event_date, event.event_time, event.status);
            return (
              <motion.article
                key={event.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index * 0.035, 0.2) }}
                className={`relative ${expired ? 'opacity-55' : ''}`}
              >
                {expired && <span className="absolute left-3 top-3 z-20 rounded-full border border-white/10 bg-[#07111B]/90 px-3 py-1 text-xs font-semibold text-slate-400">Ended</span>}
                <EventCard
                  variant="feed"
                  index={index}
                  userInitial={event.userInitial}
                  userName={event.userName}
                  actionText={event.actionText}
                  emoji={event.emoji}
                  description={event.description}
                  location={event.location_city || ''}
                  date={event.date}
                  eventTime={event.event_time}
                  audience={event.audience}
                  interestedCount={event.interestedCount}
                  accentColor={event.accentColor}
                  audienceColor={event.audienceColor}
                  coverImage={event.coverImage}
                  isVerified={event.isVerified}
                  reliabilityScore={event.reliabilityScore}
                  averageRating={event.averageRating}
                  reviewCount={event.reviewCount}
                  eventId={event.id}
                  currentUserId={currentUser?.id}
                  isLiked={likedEventIds.includes(String(event.id))}
                  isSaved={savedEventIds.includes(String(event.id))}
                  onLike={() => toggleEventLike(String(event.id))}
                  onComments={() => openEventDetail(event, actualIndex)}
                  onCardClick={() => openEventDetail(event, actualIndex)}
                  onInterested={() => handleInterested(event, actualIndex)}
                  onSaveChange={(saved) => {
                    setSavedEventIds((current) => {
                      const next = saved
                        ? Array.from(new Set([...current, String(event.id)]))
                        : current.filter((id) => id !== String(event.id));
                      localStorage.setItem(savedEventsKey, JSON.stringify(next));
                      return next;
                    });
                  }}
                />
              </motion.article>
            );
          })
        ) : (
          <div className="rounded-3xl border border-[#26384B] bg-[#121D29] px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sky-400/10 text-sky-300"><Search size={20} /></div>
            <p className="mt-4 text-lg font-semibold text-white">No plans match these filters</p>
            <p className="mt-1 text-sm text-slate-400">Try another city, search, or audience.</p>
            <button
              onClick={() => {
                setSearchTerm('');
                setActiveFilter('All plans');
                setSortBy('recent');
                setShowSavedOnly(false);
                setSelectedCity('All cities');
                setDisplayLimit(12);
              }}
              className="mt-5 rounded-xl border border-sky-300/25 bg-sky-400/10 px-4 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-400/15"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Load More */}
      <div className="mx-auto flex max-w-[700px] justify-center pb-12">
        {displayedEvents.length > displayLimit && (
          <button 
            onClick={() => setDisplayLimit(prev => prev + 12)}
            className="group flex items-center gap-2 rounded-xl border border-[#2B4054] bg-[#121D29] px-5 py-3 text-sm font-semibold text-slate-300 transition hover:border-sky-300/40 hover:bg-[#172636] hover:text-white">
            <Loader2 size={16} className="group-hover:animate-spin" />
            <span>Load more plans</span>
          </button>
        )}
        <div ref={loadMoreRef} className="h-1 w-full" />
      </div>
        </section>
      </div>
    </motion.div>);

}