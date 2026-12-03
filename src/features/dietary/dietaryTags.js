/** The dietary tags a store can state. Same list and order as the API (GET /api/meta/options, dietaryTags). */
export const DIETARY_TAGS = [
	{ value: 'vegetarian', label: 'Vegetarian' },
	{ value: 'vegan', label: 'Vegan' },
	{ value: 'halal', label: 'Halal' },
	{ value: 'kosher', label: 'Kosher' },
	{ value: 'gluten_free', label: 'Gluten-free' },
	{ value: 'dairy_free', label: 'Dairy-free' },
	{ value: 'nut_free', label: 'Nut-free' },
];

export const MAX_ALLERGEN_NOTES = 300;

export const tagLabel = (value) => DIETARY_TAGS.find((t) => t.value === value)?.label || value;

/** Form values for a menu item or listing that may or may not have dietary details yet. */
export const dietaryInitial = (source) => ({
	dietaryTags: [...(source?.dietary?.tags || [])],
	allergenNotes: source?.dietary?.allergenNotes || '',
});

/** What the API expects. Empty tags and empty notes mean "unknown" to customers. */
export const dietaryBody = (values) => ({ tags: values.dietaryTags, allergenNotes: values.allergenNotes.trim() });

export const validateDietary = (values) =>
	values.allergenNotes.trim().length > MAX_ALLERGEN_NOTES ? { allergenNotes: `Allergen notes must be ${MAX_ALLERGEN_NOTES} characters or fewer` } : {};

/** Server field names (dietary.tags.0, dietary.allergenNotes) back onto the form's fields. */
export const mapDietaryField = (name) => {
	if (name === 'dietary.allergenNotes') return 'allergenNotes';
	if (name === 'dietary' || name.startsWith('dietary.tags')) return 'dietaryTags';
	return name;
};
