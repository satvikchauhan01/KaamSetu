import { Badge } from './ui.jsx';
import { STATUS, statusLabel } from '../lib/format.js';

export default function StatusBadge({ status }) {
  return <Badge tone={STATUS[status]?.tone ?? 'slate'} dot>{statusLabel(status)}</Badge>;
}
