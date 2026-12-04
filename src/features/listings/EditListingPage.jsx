import { Link, useNavigate, useParams } from 'react-router-dom';
import { listingsApi } from '../../api/endpoints';
import useAsync from '../../hooks/useAsync';
import useForm from '../../hooks/useForm';
import { rules, validateAll } from '../../validation/rules';
import PageHeader from '../../components/PageHeader';
import QueryState from '../../components/QueryState';
import FormErrorSummary from '../../components/FormErrorSummary';
import Button from '../../components/Button';
import Alert from '../../components/Alert';
import { TextAreaField, TextField } from '../../components/fields';
import { toLocalInput } from '../../utils';
import DietaryFields from '../dietary/DietaryFields';
import { dietaryBody, dietaryInitial, mapDietaryField, validateDietary } from '../dietary/dietaryTags';

const toIso = (local) => new Date(local).toISOString();

/** The form shows times to the minute. An untouched time keeps its exact saved value, so saving other changes never shifts the pickup window (or shows up as a change in the history). */
const sameMinute = (local, iso) => local === toLocalInput(iso);
import { DEFAULT_MAX_PER_RESERVATION } from '../reservations/reservation';

const keepOrConvert = (local, iso) => (sameMinute(local, iso) ? iso : toIso(local));

function EditForm({ listing }) {
	const navigate = useNavigate();
	const reserved = listing.quantityReserved;
	const form = useForm({
		initialValues: {
			title: listing.title,
			description: listing.description,
			price: String(listing.price),
			quantityTotal: String(listing.quantityTotal),
			maxPerReservation: String(listing.maxPerReservation ?? DEFAULT_MAX_PER_RESERVATION),
			pickupStart: toLocalInput(listing.pickupStart),
			pickupEnd: toLocalInput(listing.pickupEnd),
			...dietaryInitial(listing),
		},
		mapServerField: mapDietaryField,
		fieldOrder: ['title', 'price', 'description', 'dietaryTags', 'allergenNotes', 'quantityTotal', 'maxPerReservation', 'pickupStart', 'pickupEnd'],
		validate: (v) => {
			const errors = validateAll({ title: rules.itemName, description: rules.itemDescription, price: rules.itemPrice, quantityTotal: rules.quantity, maxPerReservation: rules.maxPerReservation }, v);
			if (!errors.quantityTotal && Number(v.quantityTotal) < reserved) errors.quantityTotal = `Number of portions cannot go below ${reserved}, because ${reserved} ${reserved === 1 ? 'is' : 'are'} already reserved`;
			if (!v.pickupStart) errors.pickupStart = 'Pickup start is required';
			if (!v.pickupEnd) errors.pickupEnd = 'Pickup end is required';
			if (v.pickupStart && v.pickupEnd) {
				if (new Date(v.pickupEnd) <= new Date(v.pickupStart)) errors.pickupEnd = 'Pickup must end after it starts';
				else if (new Date(v.pickupEnd) <= new Date()) errors.pickupEnd = 'Choose a pickup time in the future';
				else if (reserved > 0 && !sameMinute(v.pickupEnd, listing.pickupEnd) && new Date(v.pickupEnd) < new Date(listing.pickupEnd)) errors.pickupEnd = 'Portions are reserved, so the pickup can end later but not earlier';
				if (reserved > 0 && !errors.pickupStart && !sameMinute(v.pickupStart, listing.pickupStart) && new Date(v.pickupStart) > new Date(listing.pickupStart)) errors.pickupStart = 'Portions are reserved, so the pickup can start earlier but not later';
			}
			return { ...errors, ...validateDietary(v) };
		},
		onSubmit: async (v) => {
			await listingsApi.update(listing.id, {
				title: v.title.trim(),
				description: v.description.trim(),
				price: Number(v.price),
				quantityTotal: Number(v.quantityTotal),
				maxPerReservation: Number(v.maxPerReservation),
				dietary: dietaryBody(v),
				pickupStart: keepOrConvert(v.pickupStart, listing.pickupStart),
				pickupEnd: keepOrConvert(v.pickupEnd, listing.pickupEnd),
			});
			navigate('/listings', { state: { notice: `${v.title.trim()} was updated.` } });
		},
	});

	return (
		<form onSubmit={form.handleSubmit} noValidate aria-label="Edit listing" className="card">
			<FormErrorSummary {...form} />
			{reserved > 0 && (
				<Alert tone="info">
					{reserved} {reserved === 1 ? 'portion is' : 'portions are'} already reserved. Reservations keep the price and pickup details they were made with, so your changes only apply to new reservations. The pickup window can only be widened now, not shortened.
				</Alert>
			)}
			<TextField label="Item name" required {...form.field('title')} />
			<TextField label="Price ($)" required inputMode="decimal" {...form.field('price')} />
			<TextAreaField label="Description" {...form.field('description')} />
			<DietaryFields form={form} />
			<TextField label="Number of portions" required inputMode="numeric" hint={reserved > 0 ? `At least ${reserved}, the number already reserved.` : undefined} {...form.field('quantityTotal')} />
			<TextField label="Most portions one customer can reserve" required inputMode="numeric" hint="Applies to new reservations. Reservations already made keep their portions." {...form.field('maxPerReservation')} />
			<TextField label="Pickup starts" type="datetime-local" required {...form.field('pickupStart')} />
			<TextField label="Pickup ends" type="datetime-local" required hint={reserved > 0 ? 'You can move this later to extend the pickup, up to 12 hours in total.' : 'Pickup windows can be up to 12 hours long.'} {...form.field('pickupEnd')} />
			<div className="actions">
				<Button type="submit" loading={form.submitting} loadingText="Saving">
					Save changes
				</Button>
				<Button variant="secondary" onClick={() => navigate('/listings')}>
					Cancel
				</Button>
			</div>
		</form>
	);
}

export default function EditListingPage() {
	const { id } = useParams();
	const { data: listing, error, loading, reload } = useAsync(() => listingsApi.get(id), [id]);
	const blocked = listing && (listing.state === 'archived' ? 'This listing is archived. Restore it on the Listings page to edit it.' : listing.state === 'ended' ? 'This pickup window has ended, so the listing cannot be changed. Create a new listing instead.' : '');

	return (
		<>
			<PageHeader title="Edit listing" subtitle="Change the details of this offer. Customers see the update straight away." documentTitle="Edit listing" />
			<QueryState loading={loading} error={error} onRetry={reload} loadingLabel="Loading listing">
				{listing &&
					(blocked ? (
						<>
							<Alert tone="warning">{blocked}</Alert>
							<Link to="/listings">Back to listings</Link>
						</>
					) : (
						<EditForm key={listing.id} listing={listing} />
					))}
			</QueryState>
		</>
	);
}
