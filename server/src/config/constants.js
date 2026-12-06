// Business rules live here, not as magic numbers in services (R3.7).

export const ROLES = Object.freeze({ CUSTOMER: 'customer', PROVIDER: 'provider', ADMIN: 'admin' });

// Paper Section VI-C lists these ten categories.
export const CATEGORIES = Object.freeze([
  'electrician',
  'plumber',
  'carpenter',
  'ac_repair',
  'appliance_repair',
  'painter',
  'home_cleaning',
  'pest_control',
  'salon_at_home',
  'ro_service',
]);

export const PRICING_MODELS = Object.freeze({ FIXED: 'FIXED', HOURLY: 'HOURLY', INSPECTION: 'INSPECTION' });

// Slots (paper Section VI-A)
export const SLOT_MINUTES = 30;
export const UNITS_PER_DAY = (24 * 60) / SLOT_MINUTES; // 48
export const MAX_TRAVEL_BUFFER_UNITS = 1;
export const PLATFORM_UTC_OFFSET_MINUTES = 330; // Asia/Kolkata, no daylight saving
export const BOOKING_HOLD_MINUTES = 15;
export const MAX_BOOKING_DAYS_AHEAD = 30;
export const MIN_BOOKING_LEAD_MINUTES = 30;
export const LATE_CANCEL_MINUTES = 120;
export const NEXT_FREE_SEARCH_DAYS = 7;
export const MAX_QUOTE_ITEMS = 10;
export const MAX_BLOCK_UNITS = 48;

// OTPs (R6.5)
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCK_MINUTES = 10;

// Provider profile limits
export const MAX_SERVICE_RADIUS_KM = 25;
export const DEFAULT_SERVICE_RADIUS_KM = 5;
export const MAX_SERVICES_PER_PROVIDER = 20;
export const MAX_CATEGORIES_PER_PROVIDER = 5;
export const MAX_WARRANTY_DAYS = 90;
export const DEFAULT_WARRANTY_DAYS = 7;

// New providers start with Monday to Saturday, 09:00 to 18:00 (units 18 to 36),
// so they can be booked as soon as they are verified. They can change it any time.
export const DEFAULT_WEEKLY_HOURS = Object.freeze(
  [1, 2, 3, 4, 5, 6].map((day) => ({ day, startUnit: 18, endUnit: 36 })),
);

export const VERIFICATION = Object.freeze({
  UNSUBMITTED: 'UNSUBMITTED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
});

export const DOC_TYPES = Object.freeze(['ID_PROOF', 'ADDRESS_PROOF', 'SKILL_CERTIFICATE']);

// Uploads (R6.8)
export const DOC_MAX_BYTES = 2 * 1024 * 1024;
export const DOC_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'application/pdf']);

// Auth
export const AUTH_COOKIE = 'ks_token';
export const TOKEN_TTL_DAYS = 7;
export const BCRYPT_COST = 10;

// Search
export const DEFAULT_SEARCH_LIMIT = 20;

// Ranking (Phase 7, paper Section VI-B). Factor order is also the tie-break order for reason labels.
export const RANKING_FACTORS = Object.freeze(['distance', 'rating', 'price', 'reliability', 'time', 'experience']);
// Paper Table V: the starting weights. Admins can change them; each profile must sum to 1.
export const DEFAULT_RANKING_WEIGHTS = Object.freeze({
  normal: Object.freeze({ distance: 0.20, rating: 0.25, price: 0.15, reliability: 0.15, time: 0.15, experience: 0.10 }),
  urgent: Object.freeze({ distance: 0.30, rating: 0.15, price: 0.05, reliability: 0.15, time: 0.30, experience: 0.05 }),
});
export const BAYES_C = 5; // paper eq. 3: reviews needed before a provider's own ratings dominate
export const NEW_PROVIDER_REVIEWS = 5; // fewer reviews than this shows the "New" label
export const RELIABILITY_WINDOW = 30; // last N decided requests
export const RELIABILITY_MIN_REQUESTS = 5; // fewer decided requests than this uses the platform average
export const EARLIEST_SLOT_HORIZON_HOURS = 48; // T in f_time; also the hard filter for "free around the requested time"
export const EXPERIENCE_CAP_YEARS = 10;
export const MAX_REASON_LABELS = 3;

// Chat and notifications (Phase 4)
export const CHAT_DAYS_AFTER_COMPLETION = 7;
export const MAX_MESSAGE_LENGTH = 1000;
export const MESSAGE_PAGE_SIZE = 50;
export const NOTIFICATION_PAGE_SIZE = 30;
export const EMAIL_PROVIDERS = Object.freeze(['mock', 'log']);

// Payments, reviews and issues (Phase 5)
export const PAYMENT_PROVIDERS = Object.freeze(['mock', 'razorpay']);
export const PAYMENT_METHODS = Object.freeze({ ONLINE: 'ONLINE', CASH: 'CASH', NONE: 'NONE' });
export const HOURLY_BILLING_STEP_MINUTES = 30;
export const REVIEW_WINDOW_DAYS = 30;
export const COMPLAINT_WINDOW_DAYS = 30;
export const ISSUE_TYPES = Object.freeze({ WARRANTY: 'WARRANTY', COMPLAINT: 'COMPLAINT' });
export const MAX_REVIEW_LENGTH = 500;
export const MAX_ISSUE_LENGTH = 1000;

// Production hardening (Phase 6, docs/EDGE_CASES.md)
export const MAX_LOGIN_FAILURES = 8; // then the account is locked for LOGIN_LOCK_MINUTES
export const LOGIN_LOCK_MINUTES = 15;
export const RESET_TOKEN_MINUTES = 30;
export const MAX_PENDING_PER_CUSTOMER = 5; // unanswered requests one customer can hold at once
export const MAX_PENDING_PER_PROVIDER_PAIR = 2; // ... and with any one provider
export const MAX_RESCHEDULES = 3;
export const NO_SHOW_GRACE_MINUTES = 120; // after the booked end time
export const STUCK_IN_PROGRESS_HOURS = 12; // after the booked end time
export const STUCK_QUOTE_HOURS = 24; // quote sent, no answer
export const UNPAID_REMINDER_HOURS = 24;
export const MAX_DOCUMENTS_PER_PROVIDER = 10;
export const READ_NOTIFICATION_TTL_DAYS = 90;
export const MAINTENANCE_SWEEP_SECONDS = 60;
export const PAGE_SIZE = 20;
// India's bounding box: rejects swapped lat/lng and (0, 0) "null island" points.
export const INDIA_BOUNDS = Object.freeze({ minLat: 6.0, maxLat: 37.5, minLng: 68.0, maxLng: 97.5 });

// Problem classifier (Phase 8, paper Section VI-C)
export const CLASSIFIER_THRESHOLD = 0.6; // θ: below it the next method is tried, then the customer chooses
export const CLASSIFIER_SUGGESTIONS = 3; // top-k shown when the classifier is unsure
export const CLASSIFIER_TEXT_MIN = 3;
export const CLASSIFIER_TEXT_MAX = 500;
export const CLASSIFIER_CHOICE_MINUTES = 60; // the customer's choice must follow the description
export const CLASSIFICATION_TTL_DAYS = 180; // stored descriptions are deleted after this
export const CLASSIFIER_LLM_TIMEOUT_MS = 8000;
