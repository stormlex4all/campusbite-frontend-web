import { describe, expect, test } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { json, mockFetch, customer, tokens } from './mockApi';
import { dietaryBody, dietaryInitial, validateDietary } from '../features/dietary/dietaryTags';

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
	description: 'Fresh',
	price: 4.5,
	quantityAvailable: 4,
	pickupStart: inHours(1),
	pickupEnd: inHours(3),
	state: 'live',
	images: [],
	store: { id: 'st1', name: 'Campus Cafe', building: 'Main Building', counterLocation: 'Counter 2', pickupInstructions: '' },
	...over,
});
const page = (data) => json(200, { success: true, data, meta: { total: data.length, page: 1, totalPages: 1 } });
const signedIn = () => {
	localStorage.setItem('campusbite.refreshToken', tokens(1).refreshToken);
	return {
		'POST /auth/refresh': { user: customer, tokens: tokens(2) },
		'GET /auth/me': { user: customer },
		'GET /vendors': () => page([]),
	};
};
const lastSearch = (calls) => new URL([...calls].reverse().find((c) => c.method === 'GET' && c.path === '/listings').url, 'http://localhost').searchParams;

describe('dietary and allergen information (Feature 5)', () => {
	test('form helpers: empty means unknown, notes are trimmed, too-long notes are refused', () => {
		expect(dietaryBody(dietaryInitial())).toEqual({ tags: [], allergenNotes: '' });
		expect(dietaryBody({ dietaryTags: ['vegan'], allergenNotes: '  contains soy ' })).toEqual({ tags: ['vegan'], allergenNotes: 'contains soy' });
		expect(Object.keys(validateDietary({ dietaryTags: [], allergenNotes: 'x'.repeat(301) }))).toContain('allergenNotes');
		expect(validateDietary({ dietaryTags: [], allergenNotes: '' })).toEqual({});
	});

	test('cards show stated tags and say unknown when nothing is stated', async () => {
		mockFetch({
			...signedIn(),
			'GET /listings': () =>
				page([
					offer({ dietary: { tags: ['vegan', 'nut_free'], allergenNotes: 'Made with soy' } }),
					offer({ id: 'o2', title: 'Mystery Bowl' }),
				]),
		});
		renderApp('/offers');
		await screen.findByRole('link', { name: 'Veggie Wrap' });
		expect(screen.getAllByText('Vegan').length).toBeGreaterThan(0);
		expect(screen.getByText('Made with soy')).toBeInTheDocument();
		expect(screen.getAllByText(/Unknown: the store has not stated any dietary tags/).length).toBe(1);
		expect(screen.getAllByText(/Unknown: the store has not given allergen information/).length).toBe(1);
	});

	test('ticking dietary tags filters the search, combined with other filters', async () => {
		const { calls } = mockFetch({ ...signedIn(), 'GET /listings': () => page([offer()]) });
		const user = userEvent.setup();
		renderApp('/offers');
		await screen.findByRole('link', { name: 'Veggie Wrap' });
		const group = screen.getByRole('group', { name: 'Dietary' });
		await user.click(within(group).getByLabelText('Vegan'));
		await user.click(within(group).getByLabelText('Halal'));
		await user.type(screen.getByLabelText('Maximum price ($)'), '5');
		await waitFor(() => {
			const p = lastSearch(calls);
			expect([p.get('dietary'), p.get('maxPrice')]).toEqual(['vegan,halal', '5']);
		});
	});

	test('the detail page shows the information and says it is not a guarantee', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer({ dietary: { tags: ['halal'], allergenNotes: 'May contain sesame' } }) });
		renderApp('/offers/o1');
		expect(await screen.findByText('May contain sesame')).toBeInTheDocument();
		expect(screen.getByText('Halal')).toBeInTheDocument();
		expect(screen.getByText(/not certifications or guarantees/i)).toBeInTheDocument();
	});

	test('the detail page says unknown when nothing is stated', async () => {
		mockFetch({ ...signedIn(), 'GET /listings/o1': offer() });
		renderApp('/offers/o1');
		expect(await screen.findByText(/Unknown: the store has not stated any dietary tags/)).toBeInTheDocument();
	});
});
