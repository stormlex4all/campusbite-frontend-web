import { afterEach, describe, expect, test } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { mockFetch, customer, vendorUser, vendorStore, tokens } from './mockApi';

const renderApp = (path) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<AuthProvider>
				<App />
			</AuthProvider>
		</MemoryRouter>,
	);

const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const signedIn = (user = vendorUser) => {
	localStorage.setItem('campusbite.refreshToken', tokens(1).refreshToken);
	return { 'POST /auth/refresh': { user, tokens: tokens(2) }, 'GET /auth/me': { user, vendor: vendorStore } };
};
const summary = (over = {}) => ({
	range: { from: '2026-11-27', to: '2026-12-03', timezone: 'America/Edmonton' },
	listings: 3,
	portions: { listed: 30, adjusted: -2, collected: 9, cancelled: 3, missed: 2, reserved: 1 },
	collectedValue: 40.5,
	collectedReservations: 4,
	activeListings: { total: 1, items: [{ id: 'l1', title: 'Veggie Wrap', price: 4.5, quantityTotal: 5, quantityAvailable: 3, pickupStart: inHours(1), pickupEnd: inHours(3), soldOut: false }] },
	upcomingPickups: { total: 1, items: [{ id: 'r1', title: 'Veggie Wrap', quantity: 2, total: 9, customerName: 'Sam Customer', pickupStart: inHours(1), pickupEnd: inHours(3), pickupCode: 'K7M2-9QXP', status: 'active' }] },
	...over,
});

afterEach(() => localStorage.clear());

describe('vendor activity summary (Feature 11)', () => {
	test('shows portions by outcome, collected sales, active listings and upcoming pickups', async () => {
		mockFetch({ ...signedIn(), 'GET /vendor/summary': summary() });
		renderApp('/summary');
		expect(await screen.findByRole('heading', { name: 'Active listings' })).toBeInTheDocument();
		const stat = (label) => screen.getByText(label, { selector: 'dt' }).closest('.stat');
		expect(within(stat('Portions listed')).getByText('30')).toBeInTheDocument();
		expect(within(stat('Portions listed')).getByText('2 removed after listing')).toBeInTheDocument();
		expect(within(stat('Collected')).getByText('9')).toBeInTheDocument();
		expect(within(stat('Cancelled')).getByText('3')).toBeInTheDocument();
		expect(within(stat('Missed')).getByText('2')).toBeInTheDocument();
		expect(within(stat('Collected sales')).getByText('$40.50')).toBeInTheDocument();
		expect(screen.getByText(/3 of 5 portions left/)).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Open pickup for Sam Customer, Veggie Wrap' })).toHaveAttribute('href', '/pickups/r1');
		expect(screen.getByText(/not a measure of environmental impact/)).toBeInTheDocument();
	});

	test('the date fields show the default range, and choosing another range asks the server for it', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /vendor/summary': (c) => (c.url.includes('from=2026-12-01') ? summary({ range: { from: '2026-12-01', to: '2026-12-02', timezone: 'x' }, portions: { listed: 5, adjusted: 0, collected: 1, cancelled: 0, missed: 0, reserved: 0 } }) : summary()) });
		renderApp('/summary');
		const from = await screen.findByLabelText('From');
		await waitFor(() => expect(from).toHaveValue('2026-11-27')); // the form is there before the answer arrives
		expect(screen.getByLabelText('To')).toHaveValue('2026-12-03');
		fireEvent.change(from, { target: { value: '2026-12-01' } }); // a date input takes a whole date at once
		fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-02' } });
		await userEvent.click(screen.getByRole('button', { name: 'Show summary' }));
		expect(await screen.findByText('2026-12-01 to 2026-12-02')).toBeInTheDocument();
		const last = calls.filter((c) => c.path === '/vendor/summary').pop();
		expect(last.url).toContain('from=2026-12-01');
		expect(last.url).toContain('to=2026-12-02');
	});

	test('an end date before the start date is explained and nothing is requested', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /vendor/summary': summary() });
		renderApp('/summary');
		const to = await screen.findByLabelText('To');
		fireEvent.change(to, { target: { value: '2026-11-01' } });
		await userEvent.click(screen.getByRole('button', { name: 'Show summary' }));
		expect(await screen.findByText('The end date must be the same as or after the start date')).toBeInTheDocument();
		expect(calls.filter((c) => c.path === '/vendor/summary').length).toBe(1);
	});

	test('a quiet range shows zeros, and says so when nothing is on offer or waiting', async () => {
		mockFetch({
			...signedIn(),
			'GET /vendor/summary': summary({ listings: 0, portions: { listed: 0, adjusted: 0, collected: 0, cancelled: 0, missed: 0, reserved: 0 }, collectedValue: 0, activeListings: { total: 0, items: [] }, upcomingPickups: { total: 0, items: [] } }),
		});
		renderApp('/summary');
		expect(await screen.findByText(/Nothing is on offer right now/)).toBeInTheDocument();
		expect(screen.getByText('No one is waiting to collect food.')).toBeInTheDocument();
		expect(screen.getByText('$0.00')).toBeInTheDocument();
	});

	test('vendors see Summary in the menu; customers cannot open the page', async () => {
		mockFetch({ ...signedIn(), 'GET /vendor/summary': summary() });
		renderApp('/summary');
		expect(within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Summary' })).toBeInTheDocument();
	});

	test('customers are kept out', async () => {
		mockFetch({ ...signedIn(customer), 'GET /vendor/summary': summary() });
		renderApp('/summary');
		await screen.findByRole('navigation', { name: 'Main' });
		expect(screen.queryByRole('heading', { name: 'Active listings' })).not.toBeInTheDocument();
	});
});
