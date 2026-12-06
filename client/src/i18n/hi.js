// Hindi text for the customer and provider screens, split by area so each file
// stays short (R3.3). The key is the English text shown in the code; keep the
// {{values}} the same in both (i18n/hi.test.js checks).
import common from './hi/common.js';
import customer from './hi/customer.js';
import booking from './hi/booking.js';
import account from './hi/account.js';
import provider from './hi/provider.js';
import notices from './hi/notices.js';
import errors from './hi/errors.js';

export const HINDI_PARTS = { common, customer, booking, account, provider, notices, errors };

export default { ...common, ...customer, ...booking, ...account, ...provider, ...notices, ...errors };
