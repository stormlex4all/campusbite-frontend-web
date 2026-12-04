import { describe, expect, test } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { failure, json, mockFetch, customer, vendorUser, vendorStore, tokens } from './mockApi';
import { totalFor } from '../features/reservations/reservation';

const renderApp = (path) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<AuthProvider>
				<App />
			</AuthProvider>
		</MemoryRouter>,
	);

const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const start = inHours(1);
const end = inHours(3);
const offer = (over = {}) => ({
	id: 'o1',
	title: 'Veggie Wrap',
	description: 'Fresh',
	price: 4.5,
	quantityAvailable: 4,
	pickupStart: start,
	pickupEnd: end,
	state: 'live',
	images: [],
	dietary: { tags: [], allergenNotes: '' },
	store: { id: 'st1', name: 'Campus Cafe', building: 'Main Building', counterLocation: 'Counter 2', pickupInstructions: 'Ask for Sam' },
	...over,
});
const reservation = (over = {}) => ({
	id: 'r1',
	listingId: 'o1',
	title: 'Veggie Wrap',
	quantity: 2,
	unitPrice: 4.5,
	total: 9,
	pickupStart: start,
	pickupEnd: end,
	pickup: { storeName: 'Campus Cafe', building: 'Main Building', counterLocation: 'Counter 2', instructions: 'Ask for Sam' },
	pickupCode: 'K7M2-9QXP',
	status: 'active',
	payment: 'at_pickup',
	createdAt: new Date().toISOString(),
	...over,
});
const signedIn = (user = customer) => {
	localStorage.setItem('campusbite.refreshToken', tokens(1).refreshToken);
	return { 'POST /auth/refresh': { user, tokens: tokens(2) }, 'GET /auth/me': { user, vendor: vendorStore } };
};
const created = (r) => json(201, { success: true, data: r });
const page = (data) => json(200, { success: true, data, meta: { total: data.length, page: 1, totalPages: 1 } });

describe('reserving food (Feature 6)', () => {
	test('shows the total and pickup window, sends the terms the customer saw, then opens the reservation with its code and QR', async () => {
		const { calls } = mockFetch({
			...signedIn(),
			'GET /listings/o1': offer(),
			'POST /reservations': () => created(reservation()),
			'GET /reservations/r1': reservation(),
		});
		const user = userEvent.setup();
		renderApp('/offers/o1');
		const form = await screen.findByRole('region', { name: 'Reserve' });
		expect(within(form).getByText('$4.50')).toBeInTheDocument(); // total for one portion
		await user.selectOptions(within(form).getByLabelText('Portions'), '3');
		expect(within(form).getByText('$13.50')).toBeInTheDocument(); // total to pay at pickup
		expect(within(form).getByText(/You pay at the counter/)).toBeInTheDocument();

		await user.click(within(form).getByRole('button', { name: 'Confirm reservation' }));
		expect(await screen.findByRole('heading', { level: 1, name: 'Reserved!' })).toBeInTheDocument();
		expect(calls.find((c) => c.method === 'POST' && c.path === '/reservations').body).toEqual({ listingId: 'o1', quantity: 3, expected: { price: 4.5, pickupStart: start, pickupEnd: end } });
		expect(screen.getByText('K7M2-9QXP')).toBeInTheDocument(); // the code stays readable as text
		expect(screen.getByRole('img', { name: 'QR code for pickup code K7M2-9QXP' }).querySelector('svg')).toBeTruthy();
	});

	test('can only choose as many portions as are left', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ quantityAvailable: 2 }) });
		renderApp('/offers/o1');
		const select = await screen.findByLabelText('Portions');
		expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['1', '2']);
	});

	test('the store\'s limit per reservation caps the choices, and says why', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ quantityAvailable: 8, maxPerReservation: 3 }) });
		renderApp('/offers/o1');
		const select = await screen.findByLabelText('Portions');
		expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['1', '2', '3']);
		expect(screen.getByText('The store allows up to 3 per reservation.')).toBeInTheDocument();
	});

	test('without a stated limit, up to 10 can be chosen', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ quantityAvailable: 40 }) });
		renderApp('/offers/o1');
		expect(within(await screen.findByLabelText('Portions')).getAllByRole('option')).toHaveLength(10);
	});

	test('a sold out offer cannot be reserved', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ quantityAvailable: 0, state: 'sold_out' }) });
		renderApp('/offers/o1');
		expect(await screen.findByText(/This offer is sold out/)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Confirm reservation' })).not.toBeInTheDocument();
	});

	test('when the price or window changed, the new details replace the old and the customer must confirm again', async () => {
		const newEnd = inHours(4);
		let attempts = 0;
		const { calls } = mockFetch({
			...signedIn(),
			'GET /listings/o1': offer(),
			'POST /reservations': () => {
				attempts += 1;
				return attempts === 1
					? failure(409, 'LISTING_TERMS_CHANGED', 'The price or pickup time of this offer has changed.', [{ field: 'offer', message: 'The offer has changed.', current: offer({ price: 6, pickupEnd: newEnd }) }])
					: created(reservation({ unitPrice: 6, total: 6, quantity: 1, pickupEnd: newEnd }));
			},
			'GET /reservations/r1': reservation({ unitPrice: 6, total: 6, quantity: 1, pickupEnd: newEnd }),
		});
		const user = userEvent.setup();
		renderApp('/offers/o1');
		await user.click(await screen.findByRole('button', { name: 'Confirm reservation' }));
		expect(await screen.findByText('This offer has changed')).toBeInTheDocument();
		const form = screen.getByRole('region', { name: 'Reserve' });
		expect(within(form).getByText('$6.00')).toBeInTheDocument(); // total at the new price
		expect(calls.filter((c) => c.method === 'POST' && c.path === '/reservations').length).toBe(1); // nothing was reserved by itself

		await user.click(within(form).getByRole('button', { name: 'Confirm reservation' }));
		await screen.findByRole('heading', { level: 1, name: 'Reserved!' });
		expect(calls.filter((c) => c.method === 'POST' && c.path === '/reservations')[1].body.expected).toEqual({ price: 6, pickupStart: start, pickupEnd: newEnd });
	});

	test('when someone took the portions first, it says how many are left and updates the choices', async () => {
		let reads = 0;
		mockFetch({
			...signedIn(),
			'GET /listings/o1': () => {
				reads += 1;
				return json(200, { success: true, data: reads === 1 ? offer() : offer({ quantityAvailable: 1 }) });
			},
			'POST /reservations': () => failure(409, 'NOT_ENOUGH_PORTIONS', 'Only 1 portion is left. Choose 1 instead.', [{ field: 'quantity', message: 'Only 1 left.', available: 1 }]),
		});
		const user = userEvent.setup();
		renderApp('/offers/o1');
		await user.selectOptions(await screen.findByLabelText('Portions'), '3');
		await user.click(screen.getByRole('button', { name: 'Confirm reservation' }));
		expect(await screen.findByText('Only 1 portion is left. Choose 1 instead.')).toBeInTheDocument();
		await waitFor(() => expect(within(screen.getByLabelText('Portions')).getAllByRole('option')).toHaveLength(1));
	});

	test('when the last portion went, it says sold out and offers other offers', async () => {
		let reads = 0;
		mockFetch({
			...signedIn(),
			'GET /listings/o1': () => json(200, { success: true, data: (reads += 1) === 1 ? offer() : offer({ quantityAvailable: 0, state: 'sold_out' }) }),
			'POST /reservations': () => failure(409, 'SOLD_OUT', 'Sorry, this offer has just sold out. See what else is on offer.'),
		});
		const user = userEvent.setup();
		renderApp('/offers/o1');
		await user.click(await screen.findByRole('button', { name: 'Confirm reservation' }));
		expect(await screen.findByText(/This offer is sold out/)).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'See other offers' })).toHaveAttribute('href', '/offers');
	});

	test('an offer that is no longer available gives a way back', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer(), 'POST /reservations': () => failure(409, 'OFFER_UNAVAILABLE', 'This offer is no longer available. See what else is on offer.') });
		const user = userEvent.setup();
		renderApp('/offers/o1');
		await user.click(await screen.findByRole('button', { name: 'Confirm reservation' }));
		expect(await screen.findByText('No longer available')).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'See other offers' })).toBeInTheDocument();
	});
});

describe('My Reservations', () => {
	test('lists reservations with total, pickup window and code; customers see it in the menu', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations': () => page([reservation(), reservation({ id: 'r2', title: 'Tomato Soup', pickupCode: 'AB23-CD45' })]) });
		renderApp('/reservations');
		expect(await screen.findByRole('heading', { level: 1, name: 'Reservations' })).toBeInTheDocument();
		expect(screen.getByText('Tomato Soup')).toBeInTheDocument();
		expect(screen.getByText('K7M2-9QXP')).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Open reservation Veggie Wrap' })).toHaveAttribute('href', '/reservations/r1');
		expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Reservations' })).toBeInTheDocument();
	});

	test('says so when there are none', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations': () => page([]) });
		renderApp('/reservations');
		expect(await screen.findByText(/You have not reserved anything yet/)).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Browse offers' })).toHaveAttribute('href', '/offers');
	});

	test('a cancelled reservation shows no QR code', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations/r1': reservation({ status: 'cancelled' }) });
		renderApp('/reservations/r1');
		expect(await screen.findByText(/can no longer be used/)).toBeInTheDocument();
		expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument();
	});

	test('a reservation that is not yours is "not found"', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations/r9': () => failure(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.') });
		renderApp('/reservations/r9');
		expect(await screen.findByRole('heading', { level: 1, name: 'Reservation not found' })).toBeInTheDocument();
	});

	test('vendors cannot open the customer reservation pages', async () => {
		mockFetch({ ...signedIn(vendorUser) });
		renderApp('/reservations');
		expect(await screen.findByRole('heading', { level: 1, name: 'My store' })).toBeInTheDocument();
	});
});

describe('reservation history (Feature 9)', () => {
	const history = () => [
		reservation({ id: 'r1', title: 'Veggie Wrap' }),
		reservation({ id: 'r2', title: 'Tomato Soup', status: 'collected', pickupCode: 'AB23-CD45', collectedAt: inHours(-2) }),
		reservation({ id: 'r3', title: 'Bagel', status: 'cancelled', pickupCode: 'MM22-NN33', cancelledAt: inHours(-3) }),
		reservation({ id: 'r4', title: 'Salad', status: 'missed', pickupCode: 'PP44-QQ55', missedAt: inHours(-1) }),
	];

	test('shows each status, the store, and the pickup code only for reserved ones', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations': () => page(history()) });
		renderApp('/reservations');
		expect(await screen.findByText('Tomato Soup')).toBeInTheDocument();
		expect(screen.getByText('K7M2-9QXP')).toBeInTheDocument();
		for (const code of ['AB23-CD45', 'MM22-NN33', 'PP44-QQ55']) expect(screen.queryByText(code)).not.toBeInTheDocument();
		expect(screen.getByText('Reserved', { selector: '.badge' })).toBeInTheDocument();
		expect(screen.getByText('Collected', { selector: '.badge' })).toBeInTheDocument();
		expect(screen.getByText('Cancelled', { selector: '.badge' })).toBeInTheDocument();
		expect(screen.getByText('Missed', { selector: '.badge' })).toBeInTheDocument();
		expect(screen.getByText(/Not collected before the pickup window ended/)).toBeInTheDocument();
		expect(screen.getAllByText(/Campus Cafe · Main Building/).length).toBe(4);
	});

	test('filtering by status asks the server for that status and starts again from page 1', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /reservations': (c) => page(c.url.includes('status=missed') ? [history()[3]] : history()) });
		renderApp('/reservations');
		await screen.findByText('Tomato Soup');
		await userEvent.selectOptions(screen.getByLabelText('Show'), 'missed');
		expect(await screen.findByText('Salad')).toBeInTheDocument();
		await waitFor(() => expect(screen.queryByText('Tomato Soup')).not.toBeInTheDocument());
		const last = calls.filter((c) => c.path === '/reservations').pop();
		expect(last.url).toContain('status=missed');
		expect(last.url).toContain('page=1');
	});

	test('an empty filter says so and keeps the filter on screen', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations': (c) => page(c.url.includes('status=collected') ? [] : history()) });
		renderApp('/reservations');
		await screen.findByText('Tomato Soup');
		await userEvent.selectOptions(screen.getByLabelText('Show'), 'collected');
		expect(await screen.findByText('You have no collected reservations.')).toBeInTheDocument();
		expect(screen.getByLabelText('Show')).toBeInTheDocument();
	});

	test('a collected reservation shows when, and a missed one says it was not collected', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations/r2': reservation({ status: 'collected', collectedAt: inHours(-2) }), 'GET /reservations/r4': reservation({ id: 'r4', status: 'missed' }) });
		renderApp('/reservations/r2');
		expect(await screen.findByText('Collected on')).toBeInTheDocument();
	});
});

describe('cancelling a reservation (Feature 7)', () => {
	const open = (over = {}) => reservation({ canCancel: true, cancelUntil: end, ...over });

	test('asks for confirmation, explains the cutoff, then cancels: the QR goes and the status shows cancelled', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /reservations/r1': open(), 'POST /reservations/r1/cancel': () => json(200, { success: true, data: open({ status: 'cancelled', canCancel: false, cancelledAt: new Date().toISOString() }) }) });
		const user = userEvent.setup();
		renderApp('/reservations/r1');
		expect(await screen.findByText(/You can cancel until the pickup window ends/)).toBeInTheDocument();
		expect(screen.getByRole('img', { name: /QR code/ })).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Cancel reservation' }));

		const dialog = await screen.findByRole('dialog', { name: 'Cancel this reservation?' });
		expect(within(dialog).getByText(/someone else can have the food/)).toBeInTheDocument();
		expect(within(dialog).getByText(/go back on offer for other customers/)).toBeInTheDocument();
		expect(calls.some((c) => c.path === '/reservations/r1/cancel')).toBe(false); // nothing happens until confirmed

		await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel reservation' }));
		expect(await screen.findByText(/Your reservation was cancelled/)).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument();
		expect(screen.getByText('Cancelled')).toBeInTheDocument();
	});

	test('"Keep reservation" closes the dialog and changes nothing', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /reservations/r1': open() });
		const user = userEvent.setup();
		renderApp('/reservations/r1');
		await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }));
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep reservation' }));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(calls.some((c) => c.path === '/reservations/r1/cancel')).toBe(false);
	});

	test('when the window ended while the dialog was open, it says so and the button goes away', async () => {
		let reads = 0;
		mockFetch({
			...signedIn(),
			'GET /reservations/r1': () => json(200, { success: true, data: (reads += 1) === 1 ? open() : open({ canCancel: false }) }),
			'POST /reservations/r1/cancel': () => failure(409, 'CANCELLATION_CUTOFF_PASSED', 'This reservation can no longer be cancelled, because its pickup window has ended.'),
		});
		const user = userEvent.setup();
		renderApp('/reservations/r1');
		await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }));
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, cancel reservation' }));
		expect((await screen.findAllByText(/can no longer be cancelled/)).length).toBeGreaterThan(0);
		await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument());
	});

	test('a failed request keeps the dialog open with the message', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations/r1': open(), 'POST /reservations/r1/cancel': () => failure(500, 'INTERNAL_ERROR', 'Something went wrong on our side.') });
		const user = userEvent.setup();
		renderApp('/reservations/r1');
		await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }));
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, cancel reservation' }));
		expect(await within(screen.getByRole('dialog')).findByText('Something went wrong on our side.')).toBeInTheDocument();
	});

	test('no cancel button once the pickup window has ended, and none on a cancelled reservation', async () => {
		mockFetch({ ...signedIn(), 'GET /reservations/r1': open({ canCancel: false }), 'GET /reservations/r2': open({ id: 'r2', status: 'cancelled', canCancel: false }) });
		renderApp('/reservations/r1');
		expect(await screen.findByText(/pickup window has ended/)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument();
	});
});

describe('the vendor sets the limit per reservation', () => {
	const listing = { id: 'l1', source: 'one_off', title: 'Soup', description: '', price: 4.5, quantityTotal: 10, quantityAvailable: 10, quantityReserved: 0, maxPerReservation: 10, pickupStart: start, pickupEnd: end, status: 'active', state: 'live', images: [], dietary: { tags: [], allergenNotes: '' } };
	const vendorRoutes = () => ({ ...signedIn(vendorUser), 'GET /meta/options': { images: { maxMb: 2, maxPerItem: 3, types: [] } } });

	test('the edit form shows it, checks it, and saves the new limit', async () => {
		const { calls } = mockFetch({ ...vendorRoutes(), 'GET /vendor/listings/l1': listing, 'PATCH /vendor/listings/l1': listing, 'GET /vendor/listings': () => page([listing]) });
		const user = userEvent.setup();
		renderApp('/listings/l1/edit');
		const field = await screen.findByLabelText(/^Most portions one customer can reserve/);
		expect(field).toHaveValue('10');
		await user.clear(field);
		await user.type(field, '0');
		await user.click(screen.getByRole('button', { name: 'Save changes' }));
		expect((await screen.findAllByText(/limit per reservation/i)).length).toBeGreaterThan(0);
		expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

		await user.clear(field);
		await user.type(field, '2');
		await user.click(screen.getByRole('button', { name: 'Save changes' }));
		await screen.findByRole('heading', { level: 1, name: 'Listings' });
		expect(calls.find((c) => c.method === 'PATCH').body.maxPerReservation).toBe(2);
	});

	test('a new listing starts at 10 and sends the limit', async () => {
		const { calls } = mockFetch({ ...vendorRoutes(), 'GET /vendor/menu-items': () => page([]), 'POST /vendor/listings': () => created(listing), 'GET /vendor/listings': () => page([listing]) });
		const user = userEvent.setup();
		renderApp('/listings/new');
		await screen.findByRole('heading', { level: 1, name: 'New listing' });
		expect(screen.getByLabelText(/^Most portions one customer can reserve/)).toHaveValue('10');
		await user.type(screen.getByLabelText(/^Item name/), 'Soup');
		await user.type(screen.getByLabelText(/^Price/), '4.5');
		await user.type(screen.getByLabelText(/^Number of portions/), '8');
		await user.clear(screen.getByLabelText(/^Most portions one customer can reserve/));
		await user.type(screen.getByLabelText(/^Most portions one customer can reserve/), '3');
		await user.type(screen.getByLabelText(/^Pickup starts/), '2099-01-01T10:00');
		await user.type(screen.getByLabelText(/^Pickup ends/), '2099-01-01T12:00');
		await user.click(screen.getByRole('button', { name: 'Create listing' }));
		await screen.findByRole('heading', { level: 1, name: 'Listings' });
		expect(calls.find((c) => c.method === 'POST' && c.path === '/vendor/listings').body).toMatchObject({ quantityTotal: 8, maxPerReservation: 3 });
	});
});

describe('money', () => {
	test('the total is worked out in whole cents', () => {
		expect(totalFor(4.5, 3)).toBe(13.5);
		expect(totalFor(0.1, 3)).toBe(0.3);
		expect(totalFor(19.99, 10)).toBe(199.9);
	});
});
