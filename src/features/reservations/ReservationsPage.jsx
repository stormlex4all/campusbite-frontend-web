import { useState } from 'react';
import { Link } from 'react-router-dom';
import { reservationsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import { LinkButton } from '../../components/Button';
import { formatDateTime, money } from '../../utils';
import { STATUS_LABELS } from './reservation';

export default function ReservationsPage() {
	const [page, setPage] = useState(1);
	const { data, error, loading, reload } = useAsync(() => reservationsApi.list({ page, limit: 10 }), [page]);
	const items = data?.data || [];
	return (
		<>
			<PageHeader title="Reservations" subtitle="Food you have reserved. Show the pickup code at the counter." documentTitle="Reservations" />
			<QueryState
				loading={loading}
				error={error}
				onRetry={reload}
				empty={!loading && !error && items.length === 0}
				emptyMessage={
					<>
						You have not reserved anything yet. <Link to="/offers">Browse offers</Link>
					</>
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
							</p>
							<p>
								Code: <strong className="code-inline">{r.pickupCode}</strong>
							</p>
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
