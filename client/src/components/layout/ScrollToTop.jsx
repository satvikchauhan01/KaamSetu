import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// A new page starts at the top, as users expect; query-only changes (filters) keep the position.
export default function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
