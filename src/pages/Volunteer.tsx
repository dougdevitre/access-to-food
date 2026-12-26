import { useState, useMemo } from 'react';
import { usePersistentState } from '../lib/usePersistentState';
import { usePageMeta } from '../lib/usePageMeta';
import { CheckCircle2, Calendar, Clock, Search, MapPin, Users, CalendarPlus, ChevronRight, Navigation, AlertCircle, HeartHandshake, Info } from 'lucide-react';
import ExternalLinkButton from '../components/ExternalLinkButton';
import NotSentNotice from '../components/NotSentNotice';
import { FOODBANK, FOOD_SEARCH } from '../lib/localHelp';

interface VolunteerShift {
  event_id: string;
  event_name: string;
  location: string;
  date: string;
  time: string;
  volunteers_needed: number;
  latitude?: number;
  longitude?: number;
  distance?: number;
}

// Haversine formula to calculate distance in miles
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // Radius of the Earth in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  return R * c;
}

// SAMPLE shifts. No organization posted them and signing up reaches no one, so
// the page always labels them as a demo and points to real places first.
const SAMPLE_SHIFTS: VolunteerShift[] = [
  {
    event_id: '1',
    event_name: 'Community Backpack Packing',
    location: 'Sample Food Bank',
    date: '2026-03-20',
    time: '09:00 AM - 12:00 PM',
    volunteers_needed: 15,
    latitude: 38.6811,
    longitude: -90.3601
  },
  {
    event_id: '2',
    event_name: 'Mobile Market Assistant',
    location: 'Sample Community Center',
    date: '2026-03-22',
    time: '01:00 PM - 04:00 PM',
    volunteers_needed: 8,
    latitude: 38.6500,
    longitude: -90.2000
  },
  {
    event_id: '3',
    event_name: 'Gleaning - Farm Harvest',
    location: 'Sample Farm',
    date: '2026-03-25',
    time: '08:00 AM - 12:00 PM',
    volunteers_needed: 20,
    latitude: 38.5500,
    longitude: -90.3000
  },
  {
    event_id: '4',
    event_name: 'Teaching Kitchen Prep',
    location: 'Sample Food Bank',
    date: '2026-03-28',
    time: '08:00 AM - 11:00 AM',
    volunteers_needed: 5,
    latitude: 38.6811,
    longitude: -90.3601
  },
  {
    event_id: '5',
    event_name: 'Emergency Food Sorting',
    location: 'Sample Food Bank',
    date: '2026-04-02',
    time: '04:00 PM - 07:00 PM',
    volunteers_needed: 10,
    latitude: 38.6811,
    longitude: -90.3601
  }
];

export default function Volunteer() {
  usePageMeta('Volunteer');
  const [activeTab, setActiveTab] = useState<'search' | 'upcoming'>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [myShifts, setMyShifts] = usePersistentState<string[]>('volunteer.demoShifts', []);
  const [notification, setNotification] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const handleGetLocation = () => {
    setIsLocating(true);
    setLocationError(null);
    
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser');
      setIsLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setIsLocating(false);
      },
      (error) => {
        console.error('Error getting location:', error);
        setLocationError('Unable to retrieve your location');
        setIsLocating(false);
      }
    );
  };

  const showNotification = (message: string) => {
    setNotification(message);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleSignUp = (eventId: string) => {
    if (!myShifts.includes(eventId)) {
      setMyShifts([...myShifts, eventId]);
      showNotification('Added to your demo list. No organization was told.');
    }
  };

  const handleCancelShift = (eventId: string) => {
    setMyShifts(myShifts.filter(id => id !== eventId));
    showNotification('Removed from your demo list.');
  };

  const handleCalendarSync = (shift: VolunteerShift) => {
    // Parse the shift date and time to create a proper .ics event
    const shiftDate = new Date(shift.date);
    const timeMatch = shift.time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1]);
      const minutes = parseInt(timeMatch[2]);
      const period = timeMatch[3].toUpperCase();
      if (period === 'PM' && hours !== 12) hours += 12;
      if (period === 'AM' && hours === 12) hours = 0;
      shiftDate.setHours(hours, minutes, 0, 0);
    }

    // Parse end time from the time range
    const endDate = new Date(shiftDate);
    const endMatch = shift.time.match(/-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (endMatch) {
      let hours = parseInt(endMatch[1]);
      const minutes = parseInt(endMatch[2]);
      const period = endMatch[3].toUpperCase();
      if (period === 'PM' && hours !== 12) hours += 12;
      if (period === 'AM' && hours === 12) hours = 0;
      endDate.setHours(hours, minutes, 0, 0);
    } else {
      endDate.setHours(endDate.getHours() + 3); // Default 3hr duration
    }

    const formatICSDate = (d: Date) =>
      d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//access-to-food//Volunteer//EN',
      'BEGIN:VEVENT',
      `DTSTART:${formatICSDate(shiftDate)}`,
      `DTEND:${formatICSDate(endDate)}`,
      `SUMMARY:SAMPLE (not a real shift): ${shift.event_name}`,
      `LOCATION:${shift.location}`,
      'DESCRIPTION:Demo from access-to-food. This is not a real shift and no organization is expecting you.',
      `UID:${shift.event_id}@access-to-food`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${shift.event_name.replace(/\s+/g, '-')}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showNotification('Sample calendar file downloaded. It is marked as not a real shift.');
  };

  const filteredShifts = useMemo(() => {
    return SAMPLE_SHIFTS
      .map(shift => {
        if (userLocation && shift.latitude && shift.longitude) {
          return {
            ...shift,
            distance: calculateDistance(userLocation.lat, userLocation.lng, shift.latitude, shift.longitude)
          };
        }
        return shift;
      })
      .filter(shift => 
        !myShifts.includes(shift.event_id) &&
        (shift.event_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
         shift.location.toLowerCase().includes(searchQuery.toLowerCase()))
      )
      .sort((a, b) => {
        if (userLocation) {
          if (a.distance !== undefined && b.distance !== undefined) {
            return a.distance - b.distance;
          }
        }
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      });
  }, [userLocation, myShifts, searchQuery]);

  const upcomingShifts = useMemo(() => {
    return SAMPLE_SHIFTS.filter(shift => myShifts.includes(shift.event_id));
  }, [myShifts]);

  return (
    <div className="max-w-4xl mx-auto space-y-6 relative">
      {notification && (
        <div role="status" className="fixed top-[calc(var(--app-sticky-h,var(--app-header-h))+1rem)] right-4 bg-emerald-700 text-white px-6 py-3 rounded-xl shadow-lg font-medium flex items-center gap-2 z-50 animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5" />
          {notification}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-stone-800">Volunteer</h1>
        <p className="text-stone-600">Real places to volunteer near St. Louis, and a demo of shift sign-up.</p>
      </div>

      <NotSentNotice storageKey="volunteer.myShifts">
        <p>
          <strong>The shifts you signed up for here were not real.</strong> They were samples, and no organization was
          told. We are sorry for the mix-up. The food banks below have real shifts.
        </p>
      </NotSentNotice>

      <div className="bg-white rounded-3xl p-6 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <h2 className="text-xl font-semibold text-stone-800 mb-2 flex items-center gap-2">
          <HeartHandshake className="w-5 h-5 text-emerald-700" aria-hidden="true" />
          Volunteer for real
        </h2>
        <p className="text-stone-600 text-sm font-medium mb-3">
          Sign up on the food bank's own website. These are separate organizations, not part of this website.
        </p>
        <ExternalLinkButton href={FOODBANK.volunteer}>{FOODBANK.name}: volunteer opportunities</ExternalLinkButton>
        <ExternalLinkButton href={FOOD_SEARCH.website}>{FOOD_SEARCH.name}</ExternalLinkButton>
      </div>

      <div>
        <h2 className="text-xl font-semibold text-stone-800">Demo: shift sign-up</h2>
        <div className="mt-3 bg-blue-50 text-blue-900 p-3 rounded-xl border border-blue-100 text-sm font-medium flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            These are sample shifts, not real ones. They show how sign-up could work for a food program. Your choices stay
            on this device, and no organization sees them.
          </p>
        </div>
      </div>

      <div className="flex p-1 bg-stone-200/80 rounded-2xl w-full overflow-x-auto hide-scrollbar">
        <button
          onClick={() => setActiveTab('search')}
          aria-pressed={activeTab === 'search'}
          className={`whitespace-nowrap flex-1 min-w-max min-h-11 px-4 py-2.5 text-sm font-bold rounded-xl transition-all ${
            activeTab === 'search' ? 'bg-white text-stone-800 shadow-sm' : 'text-stone-600 hover:text-stone-800'
          }`}
        >
          Sample Shifts
        </button>
        <button
          onClick={() => setActiveTab('upcoming')}
          aria-pressed={activeTab === 'upcoming'}
          className={`whitespace-nowrap flex-1 min-w-max min-h-11 px-4 py-2.5 text-sm font-bold rounded-xl transition-all ${
            activeTab === 'upcoming' ? 'bg-white text-stone-800 shadow-sm' : 'text-stone-600 hover:text-stone-800'
          }`}
        >
          My Demo List {myShifts.length > 0 && <span className="ml-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-xs">{myShifts.length}</span>}
        </button>
      </div>

      {activeTab === 'search' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-grow max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" />
              <input 
                type="text" 
                placeholder="Search for events or locations..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search sample shifts"
                className="w-full min-h-11 pl-10 pr-4 py-2 rounded-full border border-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent shadow-sm"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleGetLocation}
                disabled={isLocating}
                className={`flex min-h-11 items-center justify-center gap-2 px-4 py-2 rounded-full border transition-colors ${
                  userLocation 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
                    : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Navigation className={`w-4 h-4 ${isLocating ? 'animate-pulse' : ''}`} />
                <span className="text-sm font-medium">
                  {isLocating ? 'Locating...' : userLocation ? 'Sorted by Distance' : 'Near Me'}
                </span>
              </button>
            </div>
          </div>

          {locationError && (
            <div className="bg-rose-50 text-rose-700 p-3 rounded-xl border border-rose-200 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {locationError}
            </div>
          )}

          {(
            <div className="grid gap-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
              {filteredShifts.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-3xl border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                  <p className="text-stone-500">No sample shifts match your search.</p>
                </div>
              ) : (
                filteredShifts.map(shift => (
                  <div key={shift.event_id} className="bg-white rounded-3xl p-6 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] transition-all flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
                    {shift.distance !== undefined && (
                      <div className="absolute top-0 right-0 bg-emerald-50 text-emerald-700 text-xs font-semibold px-4 py-1.5 rounded-bl-2xl border-b border-l border-emerald-100">
                        {shift.distance.toFixed(1)} mi
                      </div>
                    )}
                    <div className="space-y-3">
                      <h3 className="font-semibold text-xl text-stone-800">{shift.event_name}</h3>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 text-sm text-stone-600">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-stone-400" />
                          <span className="font-medium">{new Date(shift.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-stone-400" />
                          <span className="font-medium">{shift.time}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-stone-400" />
                          <span className="font-medium">{shift.location}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 bg-emerald-50 w-fit px-3 py-1.5 rounded-lg">
                        <Users className="w-4 h-4" />
                        {shift.volunteers_needed} volunteers needed
                      </div>
                    </div>
                    <button 
                    onClick={() => handleSignUp(shift.event_id)}
                    className="shrink-0 bg-emerald-700 text-white px-8 py-3 rounded-xl font-medium hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2"
                  >
                    Try Sign-Up
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'upcoming' && (
        <div className="space-y-6">
          {upcomingShifts.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] text-center">
              <Calendar className="w-12 h-12 text-stone-300 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-stone-800 mb-2">Your demo list is empty</h3>
              <p className="text-stone-500 mb-8">Try sign-up on a sample shift to see how it works.</p>
              <button 
                onClick={() => setActiveTab('search')}
                className="bg-emerald-700 text-white px-8 py-3 rounded-xl font-medium hover:bg-emerald-800 transition-colors"
              >
                See Sample Shifts
              </button>
            </div>
          ) : (
            upcomingShifts.map(shift => (
              <div key={shift.event_id} className="bg-white rounded-3xl p-6 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border-l-4 border-l-emerald-500">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
                  <div className="space-y-3">
                    <h3 className="font-semibold text-xl text-stone-800">{shift.event_name}</h3>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 text-sm text-stone-600">
                      <div className="flex items-center gap-2 font-medium text-stone-800">
                        <Calendar className="w-4 h-4 text-emerald-600" />
                        {new Date(shift.date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-stone-400" />
                        <span className="font-medium">{shift.time}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-stone-600">
                      <MapPin className="w-4 h-4 text-stone-400" />
                      <span className="font-medium">{shift.location}</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleCancelShift(shift.event_id)}
                    className="text-sm text-rose-600 font-medium hover:text-rose-700 hover:bg-rose-50 px-4 py-2 rounded-lg transition-colors md:self-start"
                  >
                    Remove
                  </button>
                </div>
                
                <div className="flex flex-wrap gap-3 pt-5 border-t border-stone-100">
                  <button 
                    onClick={() => handleCalendarSync(shift)}
                    className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg text-sm font-medium hover:bg-stone-200 transition-colors"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    Add to Calendar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
