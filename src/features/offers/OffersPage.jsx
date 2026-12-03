import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { offersApi, storesApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import useDebounce from '../../hooks/useDebounce';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import Button from '../../components/Button';
import { SelectField, TextField } from '../../components/fields';
import { formatDateTime, money } from '../../utils';
import { PICKUP_OPTIONS, pickupRange } from './pickupPresets';

/** A price the customer typed: '' means no limit, a number is the limit, null means it is not a usable price. */
function parsePrice(text) {
	const t = text.trim();
	if (!t) return '';
	const n = Number(t);
	return Number.isFinite(n) && n > 0 && n <= 1000 ? n : null;
}

export default function OffersPage() {
	const [params, setParams] = useSearchParams();
	const [q, setQ] = useState(params.get('q') || '');
	const [vendorId, setVendorId] = useState(params.get('vendorId') || '');
	const [priceText, setPriceText] = useState(params.get('maxPrice') || '');
	const [pickup, setPickup] = useState(params.get('pickup') || '');
	const [page, setPage] = useState(Number(params.get('page')) || 1);

	const search = useDebounce(q.trim(), 300);
	const debouncedPrice = useDebounce(priceText, 300);
	const maxPrice = parsePrice(debouncedPrice);
	const priceError = priceText.trim() && parsePrice(priceText) === null ? 'Enter a price above 0, like 5 or 7.50' : '';

	// Keep the filters in the address, so Back from an offer returns to the same results.
	useEffect(() => {
		const next = {};
		if (search) next.q = search;
		if (vendorId) next.vendorId = vendorId;
		if (maxPrice) next.maxPrice = String(maxPrice);
		if (pickup) next.pickup = pickup;
		if (page > 1) next.page = String(page);
		if (new URLSearchParams(next).toString() !== params.toString()) setParams(next, { replace: true });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [search, vendorId, maxPrice, pickup, page]);

	const stores = useAsync(() => storesApi.list({ limit: 100 }), []);
	const { data, error, loading, reload } = useAsync(
		() => offersApi.search({ q: search, vendorId, maxPrice: maxPrice || undefined, ...pickupRange(pickup), page, limit: 12 }),
		[search, vendorId, maxPrice, pickup, page],
	);
	const items = data?.data || [];
	const total = data?.meta?.total ?? 0;
	const filtered = Boolean(search || vendorId || maxPrice || pickup);

	const change = (setter) => (e) => {
		setter(e.target.value);
		setPage(1);
	};
	const clear = () => {
		setQ('');
		setVendorId('');
		setPriceText('');
		setPickup('');
		setPage(1);
	};

	return (
		<>
			<PageHeader title="Offers" subtitle="Surplus food you can pick up from campus stores, soonest first." documentTitle="Offers" />
			<form role="search" aria-label="Find offers" className="filters" onSubmit={(e) => e.preventDefault()}>
				<TextField label="Search food or store" type="search" value={q} onChange={change(setQ)} placeholder="e.g. wrap or Campus Cafe" />
				<SelectField
					label="Store"
					value={vendorId}
					onChange={change(setVendorId)}
					options={[{ value: '', label: 'All stores' }, ...(stores.data?.data || []).map((s) => ({ value: s.id, label: s.storeName }))]}
				/>
				<TextField label="Maximum price ($)" inputMode="decimal" value={priceText} onChange={change(setPriceText)} error={priceError} placeholder="e.g. 5" />
				<SelectField label="Pickup time" value={pickup} onChange={change(setPickup)} options={PICKUP_OPTIONS} />
				<div className="actions">
					<Button variant="secondary" onClick={clear} disabled={!filtered && !priceText}>
						Clear filters
					</Button>
					<Button variant="ghost" onClick={reload}>
						Refresh
					</Button>
				</div>
			</form>
			<p className="sr-only" aria-live="polite">
				{!loading && !error ? `${total} ${total === 1 ? 'offer' : 'offers'} found` : ''}
			</p>
			<QueryState
				loading={loading}
				error={error}
				onRetry={reload}
				empty={!loading && !error && items.length === 0}
				emptyMessage={filtered ? 'No offers match these filters. Try a higher price, a different pickup time or another store, or clear the filters.' : 'There are no offers right now. Check back soon.'}
				loadingLabel="Loading offers"
			>
				<ul className="card-grid">
					{items.map((o) => (
						<li key={o.id} className="card">
							<h2>
								<Link to={`/offers/${o.id}`}>{o.title}</Link>
							</h2>
							<p>
								<strong>{money(o.price)}</strong> · {o.quantityAvailable} left
							</p>
							<p>
								{o.store.name} · {o.store.building}
							</p>
							<p className="muted">
								Pickup {formatDateTime(o.pickupStart)} to {formatDateTime(o.pickupEnd)}
							</p>
						</li>
					))}
				</ul>
				<Pagination meta={data?.meta} onPage={setPage} />
			</QueryState>
		</>
	);
}
