import { describe, expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { failure, json, mockFetch, customer, tokens } from './mockApi';
import { pickupRange } from '../features/offers/pickupPresets';

const renderApp = (path) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<AuthProvider>
				<App />
			</AuthProvider>
		</MemoryRouter>,
	);

const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const offer = (over = {}) => ({
	id: 'o1',
	title: 'Veggie Wrap',
	description: 'Fresh and crunchy',
	price: 4.5,
	quantityAvailable: 4,
	pickupStart: inHours(1),
	pickupEnd: inHours(3),
	state: 'live',
	images: [],
	store: { id: 'st1', name: 'Campus Cafe', building: 'Main Building', counterLocation: 'Counter 2', pickupInstructions: 'Ask for Sam' },
	...over,
});
const page = (data, meta = {}) => json(200, { success: true, data, meta: { total: data.length, page: 1, totalPages: 1, ...meta } });
const stores = [
	{ id: 'st1', storeName: 'Campus Cafe', building: 'Main Building' },
	{ id: 'st2', storeName: 'North Deli', building: 'North Hall' },
];
const signedIn = () => {
	localStorage.setItem('campusbite.refreshToken', tokens(1).refreshToken);
	return {
		'POST /auth/refresh': { user: customer, tokens: tokens(2) },
		'GET /auth/me': { user: customer },
		'GET /vendors': () => page(stores),
	};
};
const lastSearch = (calls) => new URL([...calls].reverse().find((c) => c.method === 'GET' && c.path === '/listings').url, 'http://localhost').searchParams;

describe('search and filter offers (Feature 4)', () => {
	test('shows offers with price, portions left, store and pickup, linking to the details', async () => {
		mockFetch({ ...signedIn(), 'GET /listings': () => page([offer(), offer({ id: 'o2', title: 'Tomato Soup', price: 3, quantityAvailable: 1 })]) });
		renderApp('/offers');
		expect(await screen.findByRole('link', { name: 'Veggie Wrap' })).toHaveAttribute('href', '/offers/o1');
		expect(screen.getByText(/\$4\.50/)).toBeInTheDocument();
		expect(screen.getByText(/4 left/)).toBeInTheDocument();
		expect(screen.getAllByText(/Campus Cafe · Main Building/).length).toBe(2);
		expect(screen.getByText('2 offers found')).toBeInTheDocument();
	});

	test('searching sends a debounced request, and the filters combine', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /listings': () => page([offer()]) });
		const user = userEvent.setup();
		renderApp('/offers');
		await screen.findByRole('link', { name: 'Veggie Wrap' });
		const before = calls.filter((c) => c.path === '/listings').length;

		await user.type(screen.getByLabelText('Search food or store'), 'wrap');
		await waitFor(() => expect(lastSearch(calls).get('q')).toBe('wrap'));
		expect(calls.filter((c) => c.path === '/listings').length).toBe(before + 1); // one request for the whole word, not one per letter

		await user.selectOptions(screen.getByLabelText('Store'), 'st2');
		await user.type(screen.getByLabelText('Maximum price ($)'), '5');
		await user.selectOptions(screen.getByLabelText('Pickup time'), 'today');
		await waitFor(() => {
			const p = lastSearch(calls);
			expect([p.get('q'), p.get('vendorId'), p.get('maxPrice')]).toEqual(['wrap', 'st2', '5']);
			expect(p.get('pickupFrom')).toBeTruthy();
			expect(p.get('pickupTo')).toBeTruthy();
		});
	});

	test('a price that is not a price is explained and not sent', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /listings': () => page([offer()]) });
		const user = userEvent.setup();
		renderApp('/offers');
		await screen.findByRole('link', { name: 'Veggie Wrap' });
		await user.type(screen.getByLabelText('Maximum price ($)'), 'cheap');
		expect(await screen.findByText('Enter a price above 0, like 5 or 7.50')).toBeInTheDocument();
		await new Promise((r) => setTimeout(r, 450));
		expect(lastSearch(calls).get('maxPrice')).toBeNull();
	});

	test('with filters on, an empty result says how to adjust them, and Clear filters brings everything back', async () => {
		const { calls } = mockFetch({
			...signedIn(),
			'GET /listings': (c) => (new URL(c.url, 'http://localhost').searchParams.get('maxPrice') ? page([]) : page([offer()])),
		});
		const user = userEvent.setup();
		renderApp('/offers?maxPrice=1');
		expect(await screen.findByText(/No offers match these filters/)).toBeInTheDocument();
		expect(screen.getByLabelText('Maximum price ($)')).toHaveValue('1');

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));
		expect(await screen.findByRole('link', { name: 'Veggie Wrap' })).toBeInTheDocument();
		expect(screen.getByLabelText('Maximum price ($)')).toHaveValue('');
		expect(lastSearch(calls).get('maxPrice')).toBeNull();
	});

	test('with no filters and nothing on offer, it says to check back', async () => {
		mockFetch({ ...signedIn(), 'GET /listings': () => page([]) });
		renderApp('/offers');
		expect(await screen.findByText('There are no offers right now. Check back soon.')).toBeInTheDocument();
	});

	test('a failed search offers to try again', async () => {
		let fail = true;
		mockFetch({ ...signedIn(), 'GET /listings': () => (fail ? failure(500, 'INTERNAL_ERROR', 'Something went wrong on our side.') : page([offer()])) });
		const user = userEvent.setup();
		renderApp('/offers');
		expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument();
		fail = false;
		await user.click(screen.getByRole('button', { name: 'Try again' }));
		expect(await screen.findByRole('link', { name: 'Veggie Wrap' })).toBeInTheDocument();
	});

	test('the filters are kept in the address', async () => {
		mockFetch({ ...signedIn(), 'GET /listings': () => page([offer()]) });
		const user = userEvent.setup();
		renderApp('/offers?q=soup&pickup=tomorrow');
		await screen.findByRole('link', { name: 'Veggie Wrap' });
		expect(screen.getByLabelText('Search food or store')).toHaveValue('soup');
		expect(screen.getByLabelText('Pickup time')).toHaveValue('tomorrow');
		await user.click(screen.getByRole('button', { name: 'Clear filters' }));
		expect(screen.getByLabelText('Search food or store')).toHaveValue('');
	});
});

describe('offer details', () => {
	test('shows the food, price, portions left, pickup window and where to collect it', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer() });
		renderApp('/offers/o1');
		expect(await screen.findByRole('heading', { level: 1, name: 'Veggie Wrap' })).toBeInTheDocument();
		expect(screen.getByText('Fresh and crunchy')).toBeInTheDocument();
		expect(screen.getAllByText(/\$4\.50/).length).toBeGreaterThan(0); // the price, and the total in the reserve form
		expect(screen.getByText(/Counter 2/)).toBeInTheDocument();
		expect(screen.getByText('Ask for Sam')).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Campus Cafe' })).toHaveAttribute('href', '/stores/st1');
		expect(screen.getByRole('link', { name: '← Back to offers' })).toHaveAttribute('href', '/offers');
	});

	test('says so when the offer has sold out, or is no longer available', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ state: 'sold_out', quantityAvailable: 0 }), 'GET /listings/o2': failure(404, 'OFFER_NOT_FOUND', 'Offer not found') });
		const first = renderApp('/offers/o1');
		expect(await screen.findByText('This offer is sold out.')).toBeInTheDocument();
		first.unmount();
		renderApp('/offers/o2');
		expect(await screen.findByRole('heading', { level: 1, name: 'Offer not available' })).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'See other offers' })).toHaveAttribute('href', '/offers');
	});
});

describe('pickup time choices', () => {
	const now = new Date(2030, 5, 15, 14, 30); // 15 June 2030, 2:30 p.m. local time
	test('"now" is a one minute window around the current time', () => {
		const r = pickupRange('now', now);
		expect(new Date(r.pickupTo) - new Date(r.pickupFrom)).toBe(60000);
		expect(new Date(r.pickupFrom).getTime()).toBe(now.getTime());
	});
	test('"rest of today" runs from now to midnight; "tomorrow" is the whole next day', () => {
		const today = pickupRange('today', now);
		expect(new Date(today.pickupFrom).getTime()).toBe(now.getTime());
		expect(new Date(today.pickupTo).getTime()).toBe(new Date(2030, 5, 16).getTime());
		const tomorrow = pickupRange('tomorrow', now);
		expect(new Date(tomorrow.pickupFrom).getTime()).toBe(new Date(2030, 5, 16).getTime());
		expect(new Date(tomorrow.pickupTo).getTime()).toBe(new Date(2030, 5, 17).getTime());
	});
	test('any time sends nothing', () => {
		expect(pickupRange('', now)).toEqual({});
	});
});
