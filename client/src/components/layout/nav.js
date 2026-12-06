import {
  BarChart3, BriefcaseBusiness, CalendarClock, ClipboardList, Flag, Gauge, LayoutDashboard, MessageSquareWarning,
  Search, ShieldCheck, SlidersHorizontal, Star, UserRound, Users, Wrench,
} from 'lucide-react';

// Main navigation for each role. `end` marks links that are active only on their exact path.
export const NAV = {
  guest: [{ to: '/', label: 'Find services', icon: Search }],
  customer: [
    { to: '/', label: 'Find services', icon: Search },
    { to: '/bookings', label: 'My bookings', icon: ClipboardList },
  ],
  provider: [
    { to: '/provider', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/bookings', label: 'Jobs', icon: BriefcaseBusiness },
    { to: '/provider/services', label: 'Services', icon: Wrench },
    { to: '/provider/schedule', label: 'Schedule', icon: CalendarClock },
    { to: '/provider/profile', label: 'Profile', icon: UserRound },
  ],
  admin: [{ to: '/admin', label: 'Admin console', icon: Gauge, end: false }],
};

export const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/providers', label: 'Verification', icon: ShieldCheck },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/bookings', label: 'Bookings', icon: Flag },
  { to: '/admin/issues', label: 'Issues', icon: MessageSquareWarning },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/ranking', label: 'Ranking weights', icon: SlidersHorizontal },
];

export const roleLabel = (role) => ({ customer: 'Customer', provider: 'Service provider', admin: 'Administrator' }[role] ?? role);
