import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { reservationsApi } from '../../api/endpoints';
import Alert from '../../components/Alert';
import Button from '../../components/Button';
import { SelectField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';
import { DEFAULT_MAX_PER_RESERVATION, termsOf, totalFor } from './reservation';

/**
 * Choose portions, review the total and pickup window, and confirm. The price and window shown here are sent
 * with the request; if the store changed them in the meantime the server answers LISTING_TERMS_CHANGED with the
 * current offer, which replaces what is shown, and the customer confirms again knowingly.
 */
export default function ReserveForm({ offer, onOfferChange, onStockChanged }) {
	const navigate = useNavigate();
	const max = Math.max(1, Math.min(offer.quantityAvailable, offer.maxPerReservation ?? DEFAULT_MAX_PER_RESERVATION));
	const [quantity, setQuantity] = useState(1);
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState(null); // { tone, message, link? }
	const chosen = Math.min(quantity, max);

	const submit = async (e) => {
		e.preventDefault();
		if (busy) return;
		setBusy(true);
		setProblem(null);
		try {
			const reservation = await reservationsApi.create({ listingId: offer.id, quantity: chosen, expected: termsOf(offer) });
			navigate(`/reservations/${reservation.id}`, { state: { justReserved: true } });
		} catch (err) {
			setBusy(false);
			if (err.code === 'LISTING_TERMS_CHANGED') {
				const current = err.details?.find((d) => d.current)?.current;
				if (current) onOfferChange(current);
				setProblem({ tone: 'warning', title: 'This offer has changed', message: 'The price or pickup time changed while you were looking. Check the new details below, then confirm again if they still suit you.' });
			} else if (err.code === 'NOT_ENOUGH_PORTIONS' || err.code === 'SOLD_OUT' || err.code === 'QUANTITY_LIMIT_EXCEEDED') {
				onStockChanged();
				setProblem({ tone: 'error', title: err.code === 'SOLD_OUT' ? 'Sold out' : err.code === 'QUANTITY_LIMIT_EXCEEDED' ? 'Too many portions' : 'Not enough portions left', message: err.message, link: err.code === 'SOLD_OUT' });
			} else if (err.code === 'OFFER_UNAVAILABLE' || err.code === 'OFFER_NOT_FOUND') {
				setProblem({ tone: 'error', title: 'No longer available', message: err.message, link: true });
			} else {
				setProblem({ tone: 'error', title: 'We could not reserve this', message: err.message });
			}
		}
	};

	return (
		<section className="card" aria-labelledby="reserve-h">
			<h2 id="reserve-h">Reserve</h2>
			{problem && (
				<Alert tone={problem.tone} title={problem.title}>
					<p>{problem.message}</p>
					{problem.link && <Link to="/offers">See other offers</Link>}
				</Alert>
			)}
			<form onSubmit={submit} noValidate>
				<SelectField
					label="Portions"
					value={String(chosen)}
					onChange={(e) => setQuantity(Number(e.target.value))}
					hint={max === offer.maxPerReservation && max < offer.quantityAvailable ? `The store allows up to ${max} per reservation.` : undefined}
					options={Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
				/>
				<dl className="summary">
					<dt>Total to pay at pickup</dt>
					<dd>
						<strong>{money(totalFor(offer.price, chosen))}</strong>
					</dd>
					<dt>Pickup window</dt>
					<dd>
						{formatDateTime(offer.pickupStart)} to {formatDateTime(offer.pickupEnd)}
					</dd>
				</dl>
				<p className="hint">You pay at the counter when you collect. Reserved food is held for you until the end of the pickup window.</p>
				<Button type="submit" variant="primary" loading={busy} loadingText="Reserving…">
					Confirm reservation
				</Button>
			</form>
		</section>
	);
}
