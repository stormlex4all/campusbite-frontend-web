import { useState } from 'react';
import { Link } from 'react-router-dom';
import { vendorSummaryApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Button from '../../components/Button';
import { TextField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';

const portions = (n) => `${n} ${n === 1 ? 'portion' : 'portions'}`;

function Stat({ label, value, hint }) {
	return (
		<div className="card stat">
			<dt>{label}</dt>
			<dd>{value}</dd>
			{hint && <p className="hint">{hint}</p>}
		</div>
	);
}

export default function SummaryPage() {
	const [applied, setApplied] = useState({ from: '', to: '' }); // empty = the server's default: the last 7 days
	const [from, setFrom] = useState(null); // null = not touched yet: show the range the server chose
	const [to, setTo] = useState(null);
	const [error, setError] = useState('');
	const { data, error: loadError, loading, reload } = useAsync(() => vendorSummaryApi.get(applied), [applied.from, applied.to]);

	// The first answer tells us which days the default range covers, so the date fields show them.
	const shown = data?.range;
	const fromValue = from ?? shown?.from ?? '';
	const toValue = to ?? shown?.to ?? '';

	const submit = (e) => {
		e.preventDefault();
		if (!fromValue || !toValue) {
			setError('Choose a start date and an end date');
			return;
		}
		if (fromValue > toValue) {
			setError('The end date must be the same as or after the start date');
			return;
		}
		setError('');
		setApplied({ from: fromValue, to: toValue });
	};

	return (
		<>
			<PageHeader title="Summary" subtitle="What happened to the food you listed." documentTitle="Summary" />
			<div className="stack">
				<form className="card filters" onSubmit={submit} noValidate>
					<TextField label="From" type="date" value={fromValue} onChange={(e) => setFrom(e.target.value)} />
					<TextField label="To" type="date" value={toValue} onChange={(e) => setTo(e.target.value)} error={error} />
					<div className="actions">
						<Button type="submit">Show summary</Button>
					</div>
				</form>

				<QueryState loading={loading && !data} error={loadError} onRetry={reload} loadingLabel="Loading summary">
					{data && (
						<>
							<section aria-labelledby="figures-h">
								<h2 id="figures-h">
									{data.range.from === data.range.to ? data.range.from : `${data.range.from} to ${data.range.to}`}
								</h2>
								<p className="muted">Food whose pickup window started on these days: {data.listings} {data.listings === 1 ? 'listing' : 'listings'}.</p>
								<dl className="stats">
									<Stat label="Portions listed" value={data.portions.listed} hint={data.portions.adjusted ? `${Math.abs(data.portions.adjusted)} ${data.portions.adjusted < 0 ? 'removed' : 'added'} after listing` : undefined} />
									<Stat label="Collected" value={data.portions.collected} />
									<Stat label="Cancelled" value={data.portions.cancelled} />
									<Stat label="Missed" value={data.portions.missed} />
									<Stat label="Still waiting" value={data.portions.reserved} />
									<Stat label="Collected sales" value={money(data.collectedValue)} hint="Only collected reservations, at the price agreed" />
								</dl>
								<p className="hint">These are counts of portions, not a measure of environmental impact.</p>
							</section>

							<section aria-labelledby="active-h">
								<h2 id="active-h">Active listings</h2>
								{data.activeListings.items.length === 0 ? (
									<p className="empty">
										Nothing is on offer right now. <Link to="/listings/new">Create a listing</Link>
									</p>
								) : (
									<ul className="summary-list">
										{data.activeListings.items.map((l) => (
											<li key={l.id} className="card">
												<strong>{l.title}</strong> · {l.soldOut ? 'sold out' : `${l.quantityAvailable} of ${portions(l.quantityTotal)} left`} · {money(l.price)}
												<p className="muted">
													{formatDateTime(l.pickupStart)} to {formatDateTime(l.pickupEnd)}
												</p>
											</li>
										))}
									</ul>
								)}
								{data.activeListings.total > data.activeListings.items.length && (
									<p>
										Showing {data.activeListings.items.length} of {data.activeListings.total}. <Link to="/listings">See all listings</Link>
									</p>
								)}
							</section>

							<section aria-labelledby="pickups-h">
								<h2 id="pickups-h">Upcoming pickups</h2>
								{data.upcomingPickups.items.length === 0 ? (
									<p className="empty">No one is waiting to collect food.</p>
								) : (
									<ul className="summary-list">
										{data.upcomingPickups.items.map((r) => (
											<li key={r.id} className="card">
												<strong>{r.customerName}</strong> · {r.quantity} × {r.title} · {money(r.total)}
												<p className="muted">
													{formatDateTime(r.pickupStart)} to {formatDateTime(r.pickupEnd)}
												</p>
												<p>
													<Link to={`/pickups/${r.id}`} aria-label={`Open pickup for ${r.customerName}, ${r.title}`}>
														Open
													</Link>
												</p>
											</li>
										))}
									</ul>
								)}
								{data.upcomingPickups.total > data.upcomingPickups.items.length && (
									<p>
										Showing {data.upcomingPickups.items.length} of {data.upcomingPickups.total}. <Link to="/pickups">See the whole queue</Link>
									</p>
								)}
							</section>
						</>
					)}
				</QueryState>
			</div>
		</>
	);
}
