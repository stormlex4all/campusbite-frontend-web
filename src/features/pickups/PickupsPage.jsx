import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { vendorReservationsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import Button, { LinkButton } from '../../components/Button';
import { SelectField, TextField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';
import QrScanner from './QrScanner';
import { PICKUP_STATUS_LABELS, WINDOW_LABELS } from './pickup';

const FILTERS = [
	{ value: 'active', label: 'Waiting for pickup' },
	{ value: 'collected', label: 'Collected' },
	{ value: 'cancelled', label: 'Cancelled' },
	{ value: 'missed', label: 'Missed' },
	{ value: 'all', label: 'All' },
];

export default function PickupsPage() {
	const navigate = useNavigate();
	const [code, setCode] = useState('');
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [scanning, setScanning] = useState(false);
	const [status, setStatus] = useState('active');
	const [page, setPage] = useState(1);
	const { data, error: loadError, loading, reload } = useAsync(() => vendorReservationsApi.list({ status, page, limit: 10 }), [status, page]);
	const items = data?.data || [];

	/** Typed and scanned codes take exactly the same route: look the code up in this store's own queue. */
	const find = async (value) => {
		setBusy(true);
		setError('');
		try {
			const found = await vendorReservationsApi.lookup(value);
			navigate(`/pickups/${found.id}`);
		} catch (err) {
			setError(err.message);
			setBusy(false);
		}
	};
	const submit = (e) => {
		e.preventDefault();
		if (!code.trim()) {
			setError('Enter the pickup code');
			return;
		}
		find(code);
	};

	return (
		<>
			<PageHeader title="Pickups" subtitle="Find a customer’s reservation by its pickup code, check it, and mark it collected." documentTitle="Pickups" />
			<div className="stack">
				<section className="card" aria-labelledby="find-h">
					<h2 id="find-h">Find a reservation</h2>
					<form className="pickup-lookup" onSubmit={submit} noValidate>
						<TextField
							label="Pickup code"
							hint="Eight letters and numbers, like K7M2-9QXP. The customer shows it on their phone."
							value={code}
							onChange={(e) => setCode(e.target.value)}
							error={error}
							inputMode="text"
							autoComplete="off"
							autoCapitalize="characters"
							spellCheck={false}
							maxLength={30}
						/>
						<div className="actions">
							<Button type="submit" loading={busy} loadingText="Looking up…">
								Find reservation
							</Button>
							{!scanning && (
								<Button variant="secondary" onClick={() => setScanning(true)}>
									Scan QR code
								</Button>
							)}
						</div>
					</form>
					{scanning && (
						<QrScanner
							onClose={() => setScanning(false)}
							onCode={(text) => {
								setScanning(false);
								setCode(text);
								find(text);
							}}
						/>
					)}
				</section>

				<section aria-labelledby="queue-h">
					<h2 id="queue-h">Your queue</h2>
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
					<QueryState loading={loading} error={loadError} onRetry={reload} empty={!loading && !loadError && items.length === 0} emptyMessage={status === 'active' ? 'No one is waiting to collect food right now.' : 'Nothing to show here.'} loadingLabel="Loading pickups">
						<ul className="card-grid">
							{items.map((r) => (
								<li key={r.id} className="card">
									<h3>{r.title}</h3>
									<p>
										<span className="badge">{PICKUP_STATUS_LABELS[r.status] || r.status}</span> {r.customerName} · {r.quantity} × {money(r.unitPrice)} = <strong>{money(r.total)}</strong>
									</p>
									<p className="muted">
										{formatDateTime(r.pickupStart)} to {formatDateTime(r.pickupEnd)}
										{r.status === 'active' ? ` · ${WINDOW_LABELS[r.window]}` : ''}
									</p>
									<p>
										Code: <strong className="code-inline">{r.pickupCode}</strong>
									</p>
									<div className="actions">
										<LinkButton to={`/pickups/${r.id}`} aria-label={`Open pickup for ${r.customerName}, ${r.title}`}>
											Open
										</LinkButton>
									</div>
								</li>
							))}
						</ul>
						<Pagination meta={data?.meta} onPage={setPage} />
					</QueryState>
				</section>
			</div>
		</>
	);
}
