import { useRef, useState } from 'react';
import { menuApi } from '../../api/endpoints';
import { ApiError } from '../../api/ApiError';
import { rules } from '../../validation/rules';
import { TextField } from '../../components/fields';
import Button from '../../components/Button';
import Alert from '../../components/Alert';
import Modal from '../../components/Modal';
import Carousel from '../../components/Carousel';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Photos of one menu item: swipe through them, add (with a description for screen readers), remove (with confirmation). */
export default function ImageManager({ itemId, images, limits, onChange }) {
  const maxPerItem = limits?.maxPerItem ?? 3;
  const maxMb = limits?.maxMb ?? 2;
  const fileRef = useRef(null);
  const [alt, setAlt] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const full = images.length >= maxPerItem;

  const add = async () => {
    setProblem('');
    const file = fileRef.current?.files?.[0];
    if (!file) return setProblem('Choose a photo first.');
    if (!TYPES.includes(file.type)) return setProblem('Photos must be JPEG, PNG or WebP.');
    if (file.size > maxMb * 1024 * 1024) return setProblem(`That photo is too large. The limit is ${maxMb} MB.`);
    const altProblem = rules.imageAlt(alt);
    if (altProblem) return setProblem(altProblem);
    setBusy(true);
    try {
      onChange(await menuApi.addImage(itemId, file, alt.trim()));
      setAlt('');
      fileRef.current.value = '';
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'Could not upload the photo. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const image = toRemove;
    setToRemove(null);
    setProblem('');
    try {
      onChange(await menuApi.removeImage(itemId, image.id));
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'Could not remove the photo.');
    }
  };

  return (
    <section className="card" aria-labelledby="photos-h">
      <h2 id="photos-h">Photos</h2>
      <p className="hint">
        Up to {maxPerItem} photos (JPEG, PNG or WebP, {maxMb} MB each). Students swipe through them on your listings.
      </p>
      {problem && <Alert tone="error">{problem}</Alert>}
      {images.length === 0 ? (
        <p className="empty">No photos yet.</p>
      ) : (
        <Carousel
          key={images.map((i) => i.id).join(',')}
          images={images}
          label="Photos of this item"
          renderAction={(img) => (
            <>
              <span className="muted">{img.alt}</span>{' '}
              <Button variant="secondary" onClick={() => setToRemove(img)} aria-label={`Remove photo: ${img.alt}`}>
                Remove
              </Button>
            </>
          )}
        />
      )}
      {full ? (
        <p className="muted">You have reached the limit of {maxPerItem} photos. Remove one to add another.</p>
      ) : (
        <div className="stack">
          <div className="field">
            <label htmlFor="photo-file">Choose a photo</label>
            <input id="photo-file" type="file" accept={TYPES.join(',')} ref={fileRef} />
          </div>
          <TextField label="Describe the photo" hint="For people who cannot see it, e.g. “Wrap cut in half on a white plate”." value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={140} />
          <Button onClick={add} loading={busy} loadingText="Uploading">
            Add photo
          </Button>
        </div>
      )}
      {toRemove && (
        <Modal title="Remove this photo?" onClose={() => setToRemove(null)}>
          <p>“{toRemove.alt}” will be removed from this menu item. Listings that already use it keep showing it.</p>
          <div className="actions">
            <Button variant="danger" onClick={remove}>
              Remove photo
            </Button>
            <Button variant="secondary" onClick={() => setToRemove(null)}>
              Cancel
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
