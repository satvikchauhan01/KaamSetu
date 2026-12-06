import { useState } from 'react';
import { Send } from 'lucide-react';
import { reviews } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import Stars from '../Stars.jsx';
import { Alert, Button, Skeleton, Textarea } from '../ui.jsx';
import { useTranslation } from 'react-i18next';

export default function ReviewPanel({ booking, role }) {
  const { t } = useTranslation();
  const { data, setData } = useAsync(() => reviews.forBooking(booking.id), [booking.id]);
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  if (!data) return <Skeleton className="h-24" />;
  if (data.review) {
    return (
      <div className="space-y-2">
        <Stars value={data.review.rating} />
        {data.review.comment && <p className="rounded-2xl bg-surface-2 p-3 text-sm italic text-ink-2">“{data.review.comment}”</p>}
        {data.review.hidden && <p className="text-xs text-muted">{t('This review is hidden from the public profile by an admin.')}</p>}
      </div>
    );
  }
  if (role !== 'customer') return <p className="text-sm text-muted">{t('The customer has not reviewed this job yet.')}</p>;

  const submit = (e) => {
    e.preventDefault();
    run('review', async () => {
      const review = await reviews.create({ bookingId: booking.id, rating, comment: comment.trim() || undefined });
      setData({ review });
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">{t('How was the work? Your rating helps other customers choose.')}</p>
      <Stars value={rating} onChange={setRating} size="lg" />
      <Textarea maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('What went well, what could be better (optional)')} />
      {error && <Alert tone="error">{t(error.message)}</Alert>}
      <Button type="submit" icon={Send} disabled={!rating} loading={busy === 'review'}>{t('Post review')}</Button>
    </form>
  );
}
