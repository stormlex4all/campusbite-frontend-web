import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listingsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Pagination from '../../components/Pagination';
import { formatDateTime, money } from '../../utils';
import { tagLabel } from '../dietary/dietaryTags';

const ACTION_LABELS = {
	'listing.created': 'Created',
	'listing.updated': 'Edited',
	'listing.closed': 'Closed',
	'listing.reopened': 'Reopened',
	'listing.archived': 'Archived',
	'listing.restored': 'Restored',
};

const FIELD_LABELS = {
	title: 'Item name',
	description: 'Description',
	price: 'Price',
	quantityTotal: 'Portions',
	maxPerReservation: 'Most per reservation',
	dietaryTags: 'Dietary tags',
	allergenNotes: 'Allergen notes',
	pickupStart: 'Pickup starts',
	pickupEnd: 'Pickup ends',
};

const DATE_FIELDS = new Set(['pickupStart', 'pickupEnd']);

function formatValue(field, value) {
	if (field === 'dietaryTags') return value.length ? value.map(tagLabel).join(', ') : 'not stated';
	if (value === '' || value === null || value === undefined) return field === 'allergenNotes' ? 'not provided' : 'empty';
	if (field === 'price') return money(value);
	if (DATE_FIELDS.has(field)) return formatDateTime(value);
	return String(value);
}

export default function ListingHistoryPage() {
	const { id } = useParams();
	const [page, setPage] = useState(1);
	const listing = useAsync(() => listingsApi.get(id), [id]);
	const history = useAsync(() => listingsApi.history(id, { page, limit: 20 }), [id, page]);
	const entries = history.data?.data || [];
	const title = listing.data?.title;

	return (
		<>
			<PageHeader title={title ? `History of ${title}` : 'Listing history'} subtitle="Everything that changed on this listing, newest first." documentTitle="Listing history" />
			<p>
				<Link to="/listings">Back to listings</Link>
			</p>
			<QueryState loading={history.loading} error={history.error} onRetry={history.reload} empty={!history.loading && !history.error && entries.length === 0} emptyMessage="Nothing has been recorded for this listing yet." loadingLabel="Loading history">
				<div className="table-wrap">
					<table className="table">
						<caption className="sr-only">Listing history</caption>
						<thead>
							<tr>
								<th scope="col">When</th>
								<th scope="col">What happened</th>
								<th scope="col">By</th>
								<th scope="col">Changes</th>
							</tr>
						</thead>
						<tbody>
							{entries.map((e) => (
								<tr key={e.id}>
									<td>{formatDateTime(e.at)}</td>
									<th scope="row">{ACTION_LABELS[e.action] || e.action}</th>
									<td>{e.by}</td>
									<td>
										{e.changes ? (
											<ul>
												{Object.entries(e.changes).map(([field, { from, to }]) => (
													<li key={field}>
														{FIELD_LABELS[field] || field}: {formatValue(field, from)} → {formatValue(field, to)}
													</li>
												))}
											</ul>
										) : (
											''
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<Pagination meta={history.data?.meta} onPage={setPage} />
			</QueryState>
		</>
	);
}
