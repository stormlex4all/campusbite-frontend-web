import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { listingsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import Alert from '../../components/Alert';
import Button, { LinkButton } from '../../components/Button';
import { SelectField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';

const STATE_LABELS = { live: 'Live', sold_out: 'Sold out', ended: 'Ended', closed: 'Closed', archived: 'Archived' };
const DONE = { close: 'was closed', reopen: 'was reopened', archive: 'was archived', restore: 'was restored (closed). Reopen it when you are ready' };

export default function ListingsPage() {
	const [status, setStatus] = useState('active');
	const [page, setPage] = useState(1);
	const location = useLocation();
	const [notice, setNotice] = useState(location.state?.notice || '');
	const [error, setError] = useState('');
	const { data, error: loadError, loading, reload } = useAsync(() => listingsApi.list({ status, page }), [status, page]);
	const items = data?.data || [];

	const change = async (listing, action) => {
		setNotice('');
		setError('');
		try {
			await listingsApi[action](listing.id);
			setNotice(`${listing.title} ${DONE[action]}.`);
			reload();
		} catch (err) {
			setError(err.message);
		}
	};

	return (
		<>
			<PageHeader title="Listings" subtitle="Surplus food customers can see right now." actions={<LinkButton to="/listings/new" variant="primary">New listing</LinkButton>} />
			<div className="stack">
				{notice && <Alert tone="success">{notice}</Alert>}
				{error && <Alert tone="error">{error}</Alert>}
				<SelectField
					label="Show"
					value={status}
					onChange={(e) => {
						setStatus(e.target.value);
						setPage(1);
					}}
					options={[
						{ value: 'active', label: 'Open listings' },
						{ value: 'closed', label: 'Closed listings' },
						{ value: 'archived', label: 'Archived listings' },
						{ value: 'all', label: 'All listings' },
					]}
				/>
				<QueryState loading={loading} error={loadError} onRetry={reload} empty={!loading && !loadError && items.length === 0} emptyMessage="No listings here yet." loadingLabel="Loading listings">
					<ul className="card-grid">
						{items.map((l) => (
							<li key={l.id} className="card">
								<h2>{l.title}</h2>
								<p>
									<span className="badge">{STATE_LABELS[l.state] || l.state}</span> {l.source === 'menu_item' ? 'From a menu item' : 'One-off item'}
								</p>
								<p>
									{money(l.price)} · {l.quantityAvailable} of {l.quantityTotal} left
									{l.quantityReserved > 0 && ` · ${l.quantityReserved} reserved`}
								</p>
								<p className="muted">
									Pickup {formatDateTime(l.pickupStart)} to {formatDateTime(l.pickupEnd)}
								</p>
								{l.state === 'ended' && l.status !== 'archived' && <p className="muted">The pickup window has ended. To offer this again, create a new listing.</p>}
								<div className="actions">
									<LinkButton to={`/listings/${l.id}/history`} variant="ghost" aria-label={`History of listing ${l.title}`}>
										History
									</LinkButton>
									{l.status === 'archived' ? (
										<Button variant="secondary" onClick={() => change(l, 'restore')} aria-label={`Restore listing ${l.title}`}>
											Restore
										</Button>
									) : (
										<>
											{l.state !== 'ended' && (
												<>
													<LinkButton to={`/listings/${l.id}/edit`} aria-label={`Edit listing ${l.title}`}>
														Edit
													</LinkButton>
													{l.status === 'active' ? (
														<Button variant="secondary" onClick={() => change(l, 'close')} aria-label={`Close listing ${l.title}`}>
															Close listing
														</Button>
													) : (
														<Button variant="secondary" onClick={() => change(l, 'reopen')} aria-label={`Reopen listing ${l.title}`}>
															Reopen listing
														</Button>
													)}
												</>
											)}
											<Button variant="ghost" onClick={() => change(l, 'archive')} aria-label={`Archive listing ${l.title}`}>
												Archive
											</Button>
										</>
									)}
								</div>
							</li>
						))}
					</ul>
					<Pagination meta={data?.meta} onPage={setPage} />
				</QueryState>
			</div>
		</>
	);
}
