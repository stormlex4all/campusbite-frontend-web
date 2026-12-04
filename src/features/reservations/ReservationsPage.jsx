import { useState } from 'react';
import { Link } from 'react-router-dom';
import { reservationsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import { LinkButton } from '../../components/Button';
import { SelectField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';
import { STATUS_LABELS } from './reservation';

const FILTERS = [
	{ value: '', label: 'All reservations' },
	{ value: 'active', label: 'Reserved' },
	{ value: 'collected', label: 'Collected' },
	{ value: 'cancelled', label: 'Cancelled' },
	{ value: 'missed', label: 'Missed' },
];

/** The line that explains how a finished reservation ended. */
function Outcome({ r }) {
	if (r.status === 'collected') return <p className="muted">Collected {r.collectedAt ? formatDateTime(r.collectedAt) : ''}</p>;
	if (r.status === 'cancelled') return <p className="muted">Cancelled {r.cancelledAt ? formatDateTime(r.cancelledAt) : ''}</p>;
	if (r.status === 'missed') return <p className="muted">Not collected before the pickup window ended.</p>;
	return null;
}

export default function ReservationsPage() {
	const [status, setStatus] = useState('');
	const [page, setPage] = useState(1);
	const { data, error, loading, reload } = useAsync(() => reservationsApi.list({ status, page, limit: 10 }), [status, page]);
	const items = data?.data || [];
	return (
		<>
			<PageHeader title="Reservations" subtitle="Your reservations, current and past. Show the pickup code of a reserved one at the counter." documentTitle="Reservations" />
			<div className="filters">
				<SelectField
					label="Show"
					value={status}
					onChange={(e) => {
						setStatus(e.target.value);
						setPage(1);
					}}
					options={FILTERS}
				/>
			</div>
			<QueryState
				loading={loading}
				error={error}
				onRetry={reload}
				empty={!loading && !error && items.length === 0}
				emptyMessage={
					status ? (
						`You have no ${STATUS_LABELS[status].toLowerCase()} reservations.`
					) : (
						<>
							You have not reserved anything yet. <Link to="/offers">Browse offers</Link>
						</>
					)
				}
				loadingLabel="Loading reservations"
			>
				<ul className="card-grid">
					{items.map((r) => (
						<li key={r.id} className="card">
							<h2>{r.title}</h2>
							<p>
								<span className="badge">{STATUS_LABELS[r.status] || r.status}</span> {r.quantity} × {money(r.unitPrice)} = <strong>{money(r.total)}</strong> at pickup
							</p>
							<p className="muted">
								Pickup {formatDateTime(r.pickupStart)} to {formatDateTime(r.pickupEnd)}
							</p>
							<p className="muted">
								{r.pickup.storeName} · {r.pickup.building}
								{r.pickup.counterLocation ? ` · ${r.pickup.counterLocation}` : ''}
							</p>
							{r.status === 'active' ? (
								<p>
									Code: <strong className="code-inline">{r.pickupCode}</strong>
								</p>
							) : (
								<Outcome r={r} />
							)}
							<div className="actions">
								<LinkButton to={`/reservations/${r.id}`} aria-label={`Open reservation ${r.title}`}>
									Open
								</LinkButton>
							</div>
						</li>
					))}
				</ul>
				<Pagination meta={data?.meta} onPage={setPage} />
			</QueryState>
		</>
	);
}
