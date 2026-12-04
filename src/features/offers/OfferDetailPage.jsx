import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { offersApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import Alert from '../../components/Alert';
import Carousel from '../../components/Carousel';
import DietaryInfo from '../dietary/DietaryInfo';
import ReserveForm from '../reservations/ReserveForm';
import { formatDateTime, money } from '../../utils';

export default function OfferDetailPage() {
	const { id } = useParams();
	const { data: loaded, error, loading, reload } = useAsync(() => offersApi.get(id), [id]);
	// Newer details of this offer (the store changed it, or stock moved while the customer was reserving)
	const [newer, setNewer] = useState(null);
	const offer = newer && newer.id === loaded?.id ? newer : loaded;
	const refresh = () => offersApi.get(id).then(setNewer, () => {});

	if (error?.status === 404) {
		return (
			<>
				<PageHeader title="Offer not available" documentTitle="Offer not available" />
				<Alert tone="info">
					This offer has ended, been closed, or is no longer shown. <Link to="/offers">See other offers</Link>
				</Alert>
			</>
		);
	}
	return (
		<QueryState loading={loading} error={error} onRetry={reload} loadingLabel="Loading offer">
			{offer && (
				<>
					<PageHeader title={offer.title} subtitle={`${offer.store.name} · ${offer.store.building}`} documentTitle={offer.title} />
					<div className="stack">
						<Carousel images={offer.images} label={`Photos of ${offer.title}`} />
						{offer.state === 'sold_out' ? (
							<Alert tone="warning">
								This offer is sold out. <Link to="/offers">See other offers</Link>
							</Alert>
						) : null}
						{offer.description && <p>{offer.description}</p>}
						<p>
							<strong>{money(offer.price)}</strong> · {offer.quantityAvailable} left
						</p>
						<section className="card" aria-labelledby="food-h">
							<h2 id="food-h">Dietary and allergen information</h2>
							<DietaryInfo dietary={offer.dietary} storeName={offer.store.name} />
						</section>
						<section className="card" aria-labelledby="pickup-h">
							<h2 id="pickup-h">Pickup</h2>
							<p>
								{formatDateTime(offer.pickupStart)} to {formatDateTime(offer.pickupEnd)}
							</p>
							<p>
								<Link to={`/stores/${offer.store.id}`}>{offer.store.name}</Link>, {offer.store.building}
								{offer.store.counterLocation ? ` · ${offer.store.counterLocation}` : ''}
							</p>
							{offer.store.pickupInstructions && <p>{offer.store.pickupInstructions}</p>}
						</section>
						{offer.state === 'live' && <ReserveForm offer={offer} onOfferChange={setNewer} onStockChanged={refresh} />}
						<p>
							<Link to="/offers">← Back to offers</Link>
						</p>
					</div>
				</>
			)}
		</QueryState>
	);
}
