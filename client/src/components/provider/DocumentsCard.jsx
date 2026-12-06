import { useRef, useState } from 'react';
import { FileCheck2, FileText, Upload } from 'lucide-react';
import { documents } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { Alert, Badge, Button, Card, CardTitle, Field, Select } from '../ui.jsx';
import { currentLocale, tk } from '../../lib/i18nText.js';
import { useTranslation } from 'react-i18next';

const DOC_TYPES = { ID_PROOF: tk('ID proof'), ADDRESS_PROOF: tk('Address proof'), SKILL_CERTIFICATE: tk('Skill certificate') };
export const VERIFICATION_BADGE = {
  UNSUBMITTED: ['slate', tk('Not submitted')], PENDING: ['amber', tk('Being checked')], VERIFIED: ['green', tk('Documents checked')], REJECTED: ['red', tk('Not accepted')],
};
const MAX_BYTES = 2 * 1024 * 1024;

export default function DocumentsCard({ verification, onStatus }) {
  const { t } = useTranslation();
  const { data, reload } = useAsync(() => documents.mine(), []);
  const { busy, error, run } = useAction();
  const [file, setFile] = useState(null);
  const [docType, setDocType] = useState('ID_PROOF');
  const [message, setMessage] = useState(null);
  const [drag, setDrag] = useState(false);
  const input = useRef(null);
  const tooBig = file && file.size > MAX_BYTES;

  const choose = (f) => { setMessage(null); setFile(f ?? null); };

  const upload = (e) => {
    e.preventDefault();
    run('upload', async () => {
      const res = await documents.upload(file, docType);
      setMessage(tk('Uploaded. An admin will check it soon.'));
      onStatus?.(res.verificationStatus);
      setFile(null);
      if (input.current) input.current.value = '';
      reload({ quiet: true });
    });
  };

  const [tone, label] = VERIFICATION_BADGE[verification.status] ?? VERIFICATION_BADGE.UNSUBMITTED;

  return (
    <Card>
      <CardTitle icon={FileCheck2} title={t('Documents')} subtitle={t('Only admins can open these. They are checked before customers can find you.')} action={<Badge tone={tone} dot>{t(label)}</Badge>} />
      {verification.status === 'REJECTED' && verification.note && <Alert tone="error" className="mb-4" title={t('Why it was not accepted')}>{verification.note}</Alert>}
      <ul className="mb-5 space-y-2">
        {(data?.documents ?? []).map((d) => (
          <li key={d.id} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2.5 text-sm">
            <FileText className="size-5 text-primary" aria-hidden />
            <a className="min-w-0 flex-1 truncate font-semibold text-ink hover:text-primary-ink" href={documents.fileUrl(d.id)} target="_blank" rel="noreferrer">
              {t(DOC_TYPES[d.docType])} <span className="font-normal text-muted">· {d.originalName}</span>
            </a>
            <span className="shrink-0 text-xs text-muted">{new Date(d.createdAt).toLocaleDateString(currentLocale())}</span>
          </li>
        ))}
        {data?.documents?.length === 0 && <li className="text-sm text-muted">{t('No documents yet.')}</li>}
      </ul>
      <form onSubmit={upload} className="space-y-4">
        <Field label={t('Document type')}>
          <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
            {Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
          </Select>
        </Field>
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files[0]); }}
          className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${drag ? 'border-primary bg-primary-soft' : 'border-line-strong hover:border-primary/60'}`}
        >
          <Upload className="size-7 text-primary" aria-hidden />
          <span className="mt-2 text-sm font-semibold text-ink">{file ? file.name : t('Drop a file here or click to choose')}</span>
          <span className="text-xs text-muted">{t('JPG, PNG or PDF, up to 2 MB')}</span>
          <input ref={input} type="file" className="sr-only" accept="image/jpeg,image/png,application/pdf" onChange={(e) => choose(e.target.files[0])} />
        </label>
        {tooBig && <Alert tone="warning">{t('This file is larger than 2 MB. Please choose a smaller one or a photo at lower quality.')}</Alert>}
        <Button type="submit" icon={Upload} loading={busy === 'upload'} disabled={!file || tooBig}>{t('Upload')}</Button>
      </form>
      {error && <Alert tone="error" className="mt-3">{t(error.message)}</Alert>}
      {message && <Alert tone="success" className="mt-3">{t(message)}</Alert>}
    </Card>
  );
}
