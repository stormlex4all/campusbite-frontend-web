import { Link, useLocation, useParams } from 'react-router-dom';
import { reservationsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Alert from '../../components/Alert';
import { formatDateTime, money } from '../../utils';
import PickupQr from './PickupQr';
import { STATUS_LABELS } from './reservation';

export default function ReservationDetailPage() {
	const { id } = useParams();
	const location = useLocation();
	const { data: r, error, loading, reload } = useAsync(() => reservationsApi.get(id), [id]);

	if (error?.status === 404) {
		return (
			<>
				<PageHeader title="Reservation not found" documentTitle="Reservation not found" />
				<Alert tone="info">
					We could not find this reservation. <Link to="/reservations">See your reservations</Link>
				</Alert>
			</>
		);
	}
	return (
		<QueryState loading={loading} error={error} onRetry={reload} loadingLabel="Loading reservation">
			{r && (
				<>
					<PageHeader title={location.state?.justReserved ? 'Reserved!' : `Reservation: ${r.title}`} subtitle={r.title} documentTitle={`Reservation: ${r.title}`} />
					<div className="stack">
						{location.state?.justReserved && (
							<Alert tone="success" title="Your food is reserved">
								Show the pickup code below at the counter and pay then. You can find it again any time under Reservations.
							</Alert>
						)}
						<section className="card" aria-labelledby="code-h">
							<h2 id="code-h">Pickup code</h2>
							<p className="pickup-code" aria-label={`Pickup code ${r.pickupCode.split('').join(' ')}`}>
								{r.pickupCode}
							</p>
							{r.status === 'active' ? <PickupQr code={r.pickupCode} /> : <p className="muted">This reservation is {STATUS_LABELS[r.status].toLowerCase()}, so the code can no longer be used.</p>}
						</section>
						<section className="card" aria-labelledby="details-h">
							<h2 id="details-h">Details</h2>
							<dl className="summary">
								<dt>Status</dt>
								<dd>
									<span className="badge">{STATUS_LABELS[r.status] || r.status}</span>
								</dd>
								<dt>Portions</dt>
								<dd>{r.quantity}</dd>
								<dt>Price each</dt>
								<dd>{money(r.unitPrice)}</dd>
								<dt>Total to pay at pickup</dt>
								<dd>
									<strong>{money(r.total)}</strong>
								</dd>
								<dt>Pickup window</dt>
								<dd>
									{formatDateTime(r.pickupStart)} to {formatDateTime(r.pickupEnd)}
								</dd>
								<dt>Collect from</dt>
								<dd>
									{r.pickup.storeName}, {r.pickup.building}
									{r.pickup.counterLocation ? ` · ${r.pickup.counterLocation}` : ''}
								</dd>
							</dl>
							{r.pickup.instructions && <p>{r.pickup.instructions}</p>}
						</section>
						<p>
							<Link to="/reservations">← Back to reservations</Link>
						</p>
					</div>
				</>
			)}
		</QueryState>
	);
}
