import { useRef, useState } from 'react';
import { rules } from '../../validation/rules';
import { TextField } from '../../components/fields';
import Button from '../../components/Button';
import Alert from '../../components/Alert';

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Choose photos before the item exists. `queue` is [{ key, file, alt }] owned by the parent. */
export default function PhotoPicker({ queue, onChange, limits }) {
  const maxPerItem = limits?.maxPerItem ?? 3;
  const maxMb = limits?.maxMb ?? 2;
  const fileRef = useRef(null);
  const [problem, setProblem] = useState('');

  const choose = (e) => {
    const next = [...queue];
    const problems = [];
    for (const file of Array.from(e.target.files || [])) {
      if (next.length >= maxPerItem) problems.push(`You can add up to ${maxPerItem} photos.`);
      else if (!PHOTO_TYPES.includes(file.type)) problems.push(`${file.name}: photos must be JPEG, PNG or WebP.`);
      else if (file.size > maxMb * 1024 * 1024) problems.push(`${file.name} is too large. The limit is ${maxMb} MB.`);
      else next.push({ key: `${file.name}-${file.size}-${next.length}-${Date.now()}`, file, alt: '' });
    }
    setProblem([...new Set(problems)].join(' '));
    onChange(next);
    e.target.value = '';
  };
  const setAlt = (key, alt) => onChange(queue.map((q) => (q.key === key ? { ...q, alt } : q)));
  const drop = (key) => {
    setProblem('');
    onChange(queue.filter((q) => q.key !== key));
  };

  return (
    <fieldset className="card">
      <legend>Photos (optional)</legend>
      <p className="hint">
        Up to {maxPerItem} photos (JPEG, PNG or WebP, {maxMb} MB each). They upload when you save, and students swipe through them on your listings.
      </p>
      {problem && <Alert tone="error">{problem}</Alert>}
      {queue.length < maxPerItem && (
        <div className="field">
          <label htmlFor="new-photos">Choose photos</label>
          <input id="new-photos" type="file" multiple accept={PHOTO_TYPES.join(',')} ref={fileRef} onChange={choose} />
        </div>
      )}
      {queue.length > 0 && (
        <ul className="photo-grid">
          {queue.map((q, i) => (
            <li key={q.key}>
              <p className="muted">{q.file.name}</p>
              <TextField
                label={`Describe photo ${i + 1}`}
                hint="For people who cannot see it."
                value={q.alt}
                maxLength={140}
                error={rules.imageAlt(q.alt) || undefined}
                onChange={(e) => setAlt(q.key, e.target.value)}
              />
              <Button variant="secondary" onClick={() => drop(q.key)} aria-label={`Remove ${q.file.name} from this item`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
