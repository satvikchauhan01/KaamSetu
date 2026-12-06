// Initials on a gradient picked from the name, so the same person always gets the
// same colour. No photos are collected, so there is nothing else to show.
const GRADIENTS = [
  'from-violet-500 to-indigo-600',
  'from-fuchsia-500 to-pink-600',
  'from-orange-400 to-rose-500',
  'from-emerald-400 to-teal-600',
  'from-sky-400 to-blue-600',
  'from-amber-400 to-orange-600',
];

const SIZES = {
  sm: 'size-8 text-xs rounded-lg',
  md: 'size-11 text-sm rounded-xl',
  lg: 'size-14 text-lg rounded-2xl',
  xl: 'size-20 text-2xl rounded-3xl',
};

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
}

function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

export function Avatar({ name, size = 'md', className = '' }) {
  return (
    <span
      className={`grid shrink-0 place-items-center bg-gradient-to-br font-bold text-white shadow-sm ${GRADIENTS[hash(name ?? '') % GRADIENTS.length]} ${SIZES[size]} ${className}`}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
