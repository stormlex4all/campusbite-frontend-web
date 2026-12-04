import { useState } from 'react';
import { reservationsApi } from '../../api/endpoints';
import Alert from '../../components/Alert';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { formatDateTime } from '../../utils';

/**
 * Cancel a reservation: a button, then a confirmation that explains the cutoff (cancelling closes when the
 * pickup window ends) and what happens (the portions go back on offer for other customers).
 */
export default function CancelReservation({ reservation, onCancelled, onTooLate }) {
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const close = () => {
		setOpen(false);
		setError('');
	};
	const confirm = async () => {
		setBusy(true);
		setError('');
		try {
			onCancelled(await reservationsApi.cancel(reservation.id));
			setOpen(false);
		} catch (err) {
			if (err.code === 'CANCELLATION_CUTOFF_PASSED' || err.code === 'RESERVATION_NOT_CANCELLABLE') {
				setOpen(false);
				onTooLate(err.message);
			} else {
				setError(err.message);
			}
		}
		setBusy(false);
	};

	return (
		<>
			<Button variant="secondary" onClick={() => setOpen(true)}>
				Cancel reservation
			</Button>
			{open && (
				<Modal title="Cancel this reservation?" onClose={close}>
					<p>
						{reservation.quantity} × {reservation.title} will go back on offer for other customers, and your pickup code will stop working.
					</p>
					<p>
						You can cancel until the pickup window ends, <strong>{formatDateTime(reservation.cancelUntil)}</strong>, so please cancel as soon as you know you cannot come. That way someone else can have the food. If you change your mind later, you would need to reserve again, and the food may be gone.
					</p>
					{error && <Alert tone="error">{error}</Alert>}
					<div className="actions">
						<Button variant="danger" onClick={confirm} loading={busy} loadingText="Cancelling…">
							Yes, cancel reservation
						</Button>
						<Button variant="secondary" onClick={close} data-autofocus>
							Keep reservation
						</Button>
					</div>
				</Modal>
			)}
		</>
	);
}
