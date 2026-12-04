import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { vendorReservationsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Alert from '../../components/Alert';
import Button from '../../components/Button';
import { formatDateTime, money } from '../../utils';
import { PICKUP_STATUS_LABELS, WINDOW_LABELS } from './pickup';

export default function PickupDetailPage() {
	const { id } = useParams();
	const { data: loaded, error, loading, reload } = useAsync(() => vendorReservationsApi.get(id), [id]);
	const [updated, setUpdated] = useState(null);
	const [paid, setPaid] = useState(false);
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState('');
	const r = updated && updated.id === loaded?.id ? updated : loaded;

	const collect = async () => {
		setBusy(true);
		setProblem('');
		try {
			setUpdated(await vendorReservationsApi.collect(id));
		} catch (err) {
			setProblem(err.message);
			reload(); // the reservation may have changed (collected, cancelled, window over): show it as it is now
			setUpdated(null);
		}
		setBusy(false);
	};

	if (error?.status === 404) {
		return (
			<>
				<PageHeader title="Reservation not found" documentTitle="Reservation not found" />
				<Alert tone="info">
					This reservation is not in your queue. <Link to="/pickups">Back to pickups</Link>
				</Alert>
			</>
		);
	}
	return (
		<QueryState loading={loading && !r} error={error} onRetry={reload} loadingLabel="Loading reservation">
			{r && (
				<>
					<PageHeader title={`Pickup: ${r.title}`} subtitle={r.customerName} documentTitle={`Pickup: ${r.title}`} />
					<div className="stack">
						{updated?.status === 'collected' && (
							<Alert tone="success" title="Marked as collected">
								Hand over {r.quantity} × {r.title}.
							</Alert>
						)}
						{problem && <Alert tone="error">{problem}</Alert>}
						<section className="card" aria-labelledby="d-h">
							<h2 id="d-h">Reservation</h2>
							<p className="pickup-code" aria-label={`Pickup code ${r.pickupCode.split('').join(' ')}`}>
								{r.pickupCode}
							</p>
							<dl className="summary">
								<dt>Customer</dt>
								<dd>{r.customerName}</dd>
								<dt>Status</dt>
								<dd>
									<span className="badge">{PICKUP_STATUS_LABELS[r.status] || r.status}</span>
								</dd>
								<dt>Food</dt>
								<dd>{r.title}</dd>
								<dt>Portions</dt>
								<dd>
									<strong>{r.quantity}</strong>
								</dd>
								<dt>Price each</dt>
								<dd>{money(r.unitPrice)}</dd>
								<dt>Payment to collect</dt>
								<dd>
									<strong>{money(r.total)}</strong>
								</dd>
								<dt>Pickup window</dt>
								<dd>
									{formatDateTime(r.pickupStart)} to {formatDateTime(r.pickupEnd)}
									{r.status === 'active' ? ` (${WINDOW_LABELS[r.window].toLowerCase()})` : ''}
								</dd>
								{r.collectedAt && (
									<>
										<dt>Collected</dt>
										<dd>{formatDateTime(r.collectedAt)}</dd>
									</>
								)}
								{r.cancelledAt && (
									<>
										<dt>Cancelled</dt>
										<dd>{formatDateTime(r.cancelledAt)}</dd>
									</>
								)}
							</dl>
						</section>

						{r.status === 'active' && r.canCollect && (
							<section className="card" aria-labelledby="c-h">
								<h2 id="c-h">Hand over the food</h2>
								<p>
									Check the portions, take the payment at the counter, then mark it collected. A collected reservation cannot be collected again.
								</p>
								<p>
									<label>
										<input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> I received {money(r.total)} at the counter
									</label>
								</p>
								<div className="actions">
									<Button onClick={collect} disabled={!paid} loading={busy} loadingText="Saving…">
										Mark as collected
									</Button>
								</div>
							</section>
						)}
						{r.status === 'active' && !r.canCollect && (
							<Alert tone="warning">
								{r.window === 'upcoming' ? `Not yet. This reservation can be collected from ${formatDateTime(r.pickupStart)}.` : 'The pickup window has ended, so this reservation can no longer be collected.'}
							</Alert>
						)}
						{r.status === 'cancelled' && <Alert tone="warning">The customer cancelled this reservation. There is nothing to hand over.</Alert>}
						{r.status === 'missed' && <Alert tone="warning">This reservation was missed and can no longer be collected.</Alert>}
						{r.status === 'collected' && !updated && <Alert tone="info">This reservation was already collected. Do not hand over the food again.</Alert>}

						<p>
							<Link to="/pickups">← Back to pickups</Link>
						</p>
					</div>
				</>
			)}
		</QueryState>
	);
}
