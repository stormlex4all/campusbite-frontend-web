import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('jsqr', () => ({ default: vi.fn() }));

import jsQR from 'jsqr';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { failure, mockFetch, vendorUser, vendorStore, tokens } from './mockApi';

const renderApp = (path) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<AuthProvider>
				<App />
			</AuthProvider>
		</MemoryRouter>,
	);

const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const pickup = (over = {}) => ({
	id: 'r1',
	listingId: 'o1',
	title: 'Veggie Wrap',
	quantity: 2,
	unitPrice: 4.5,
	total: 9,
	customerName: 'Sam Customer',
	pickupStart: inHours(-1),
	pickupEnd: inHours(1),
	pickupCode: 'K7M2-9QXP',
	status: 'active',
	window: 'open',
	canCollect: true,
	collectedAt: null,
	cancelledAt: null,
	createdAt: new Date().toISOString(),
	...over,
});
const signedIn = () => {
	localStorage.setItem('campusbite.refreshToken', tokens(1).refreshToken);
	return { 'POST /auth/refresh': { user: vendorUser, tokens: tokens(2) }, 'GET /auth/me': { user: vendorUser, vendor: vendorStore } };
};
const list = (data) => () => new Response(JSON.stringify({ success: true, data, meta: { total: data.length, page: 1, totalPages: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
	localStorage.clear();
	vi.restoreAllMocks();
	delete navigator.mediaDevices;
});

describe('pickups: typing the code (Feature 8)', () => {
	test('lists the queue, finds a reservation by its code and opens it', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([pickup()]), 'GET /vendor/reservations/lookup': pickup(), 'GET /vendor/reservations/r1': pickup() });
		renderApp('/pickups');
		expect(await screen.findByText('Sam Customer', { exact: false })).toBeInTheDocument();
		await userEvent.type(screen.getByLabelText(/pickup code/i), 'k7m2 9qxp');
		await userEvent.click(screen.getByRole('button', { name: 'Find reservation' }));
		expect(await screen.findByRole('heading', { name: 'Pickup: Veggie Wrap' })).toBeInTheDocument();
		expect(calls.find((c) => c.path === '/vendor/reservations/lookup').url).toContain('code=k7m2+9qxp');
	});

	test('an unknown or wrong-store code shows the server message next to the field', async () => {
		mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]), 'GET /vendor/reservations/lookup': () => failure(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.') });
		renderApp('/pickups');
		await userEvent.type(await screen.findByLabelText(/pickup code/i), 'AAAA-BBBB');
		await userEvent.click(screen.getByRole('button', { name: 'Find reservation' }));
		expect(await screen.findByText('Reservation not found.')).toBeInTheDocument();
	});

	test('an empty code asks for one without calling the server', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]) });
		renderApp('/pickups');
		await userEvent.click(await screen.findByRole('button', { name: 'Find reservation' }));
		expect(await screen.findByText('Enter the pickup code')).toBeInTheDocument();
		expect(calls.some((c) => c.path.endsWith('/lookup'))).toBe(false);
	});
});

describe('collecting (Feature 8)', () => {
	test('shows quantity and amount, needs the payment confirmation, then marks it collected', async () => {
		const { calls } = mockFetch({
			...signedIn(),
			'GET /vendor/reservations/r1': pickup(),
			'POST /vendor/reservations/r1/collect': pickup({ status: 'collected', canCollect: false, collectedAt: new Date().toISOString() }),
		});
		renderApp('/pickups/r1');
		expect(await screen.findByText('K7M2-9QXP')).toBeInTheDocument();
		const button = screen.getByRole('button', { name: 'Mark as collected' });
		expect(button).toBeDisabled();
		await userEvent.click(screen.getByLabelText(/I received \$9\.00 at the counter/));
		await userEvent.click(button);
		expect(await screen.findByText('Marked as collected')).toBeInTheDocument();
		expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/collect')).body).toEqual({ paymentConfirmed: true });
		expect(screen.queryByRole('button', { name: 'Mark as collected' })).not.toBeInTheDocument();
	});

	test.each([
		[pickup({ status: 'collected', canCollect: false, collectedAt: inHours(0) }), /already collected/i],
		[pickup({ status: 'cancelled', canCollect: false, cancelledAt: inHours(0) }), /customer cancelled/i],
		[pickup({ status: 'missed', canCollect: false }), /was missed/i],
		[pickup({ window: 'upcoming', canCollect: false, pickupStart: inHours(2), pickupEnd: inHours(3) }), /Not yet/i],
		[pickup({ window: 'ended', canCollect: false, pickupStart: inHours(-3), pickupEnd: inHours(-1) }), /can no longer be collected/i],
	])('no collect button when it cannot be collected (%#)', async (r, text) => {
		mockFetch({ ...signedIn(), 'GET /vendor/reservations/r1': r });
		renderApp('/pickups/r1');
		expect(await screen.findByText(text)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Mark as collected' })).not.toBeInTheDocument();
	});

	test('if the server refuses (for example it was just cancelled), the reason is shown and the page refreshes', async () => {
		let reads = 0;
		mockFetch({
			...signedIn(),
			'GET /vendor/reservations/r1': () => (reads++ === 0 ? pickup() : pickup({ status: 'cancelled', canCollect: false })),
			'POST /vendor/reservations/r1/collect': () => failure(409, 'RESERVATION_CANCELLED', 'This reservation was cancelled by the customer, so there is nothing to hand over.'),
		});
		renderApp('/pickups/r1');
		await userEvent.click(await screen.findByLabelText(/I received/));
		await userEvent.click(screen.getByRole('button', { name: 'Mark as collected' }));
		expect(await screen.findByText(/cancelled by the customer/)).toBeInTheDocument();
		await waitFor(() => expect(screen.queryByRole('button', { name: 'Mark as collected' })).not.toBeInTheDocument());
	});
});

describe('scanning the QR code with the camera (Feature 14)', () => {
	const fakeCamera = () => {
		const stop = vi.fn();
		const stream = { getTracks: () => [{ stop }] };
		Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue(stream) } });
		vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
		return { stop };
	};

	test('a decoded code goes to the same look-up route, opens the reservation and stops the camera', async () => {
		const { stop } = fakeCamera();
		// the scanner reads frames only once the video has dimensions
		Object.defineProperty(HTMLVideoElement.prototype, 'readyState', { configurable: true, get: () => 4 });
		Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 64 });
		Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 48 });
		HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(64 * 48 * 4), width: 64, height: 48 }) }));
		jsQR.mockReturnValue({ data: 'K7M2-9QXP' });

		const { calls } = mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]), 'GET /vendor/reservations/lookup': pickup(), 'GET /vendor/reservations/r1': pickup() });
		renderApp('/pickups');
		await userEvent.click(await screen.findByRole('button', { name: 'Scan QR code' }));
		expect(await screen.findByRole('heading', { name: 'Pickup: Veggie Wrap' })).toBeInTheDocument();
		expect(calls.find((c) => c.path === '/vendor/reservations/lookup').url).toContain('code=K7M2-9QXP');
		expect(stop).toHaveBeenCalled();
	});

	test('when the camera is blocked, it says so and typing the code still works', async () => {
		Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' })) } });
		mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]), 'GET /vendor/reservations/lookup': pickup(), 'GET /vendor/reservations/r1': pickup() });
		renderApp('/pickups');
		await userEvent.click(await screen.findByRole('button', { name: 'Scan QR code' }));
		expect(await screen.findByText(/Camera access was blocked/)).toBeInTheDocument();
		await userEvent.type(screen.getByLabelText(/pickup code/i), 'K7M2-9QXP');
		await userEvent.click(screen.getByRole('button', { name: 'Find reservation' }));
		expect(await screen.findByRole('heading', { name: 'Pickup: Veggie Wrap' })).toBeInTheDocument();
	});

	test('a browser without camera support gets the same fallback', async () => {
		mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]) });
		renderApp('/pickups');
		await userEvent.click(await screen.findByRole('button', { name: 'Scan QR code' }));
		expect(await screen.findByText(/cannot use the camera/)).toBeInTheDocument();
	});

	test('closing the scanner stops the camera', async () => {
		const { stop } = fakeCamera();
		jsQR.mockReturnValue(null);
		mockFetch({ ...signedIn(), 'GET /vendor/reservations': list([]) });
		renderApp('/pickups');
		await userEvent.click(await screen.findByRole('button', { name: 'Scan QR code' }));
		await screen.findByText(/Hold the customer/);
		await userEvent.click(screen.getByRole('button', { name: 'Close camera' }));
		expect(stop).toHaveBeenCalled();
	});
});
