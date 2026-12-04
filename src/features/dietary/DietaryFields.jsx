import { TextAreaField } from '../../components/fields';
import { DIETARY_TAGS, MAX_ALLERGEN_NOTES } from './dietaryTags';

/**
 * The vendor's side of Feature 5: dietary tags (tick boxes) and allergen notes.
 * `form` is the useForm result; it needs the values `dietaryTags` (array) and `allergenNotes` (text).
 * Leaving both empty is allowed: customers then see the details as "unknown", never as "suitable".
 */
export default function DietaryFields({ form }) {
	const chosen = form.values.dietaryTags;
	const toggle = (value) => form.setValue('dietaryTags', chosen.includes(value) ? chosen.filter((t) => t !== value) : [...chosen, value]);
	return (
		<>
			<fieldset className="field">
				<legend>Dietary tags (optional)</legend>
				<p className="hint">Tick only what you are sure of. Customers see these as your statements, not as certifications. If you tick nothing, customers see “not stated”.</p>
				{DIETARY_TAGS.map((t) => (
					<label key={t.value} className="choice">
						<input type="checkbox" checked={chosen.includes(t.value)} onChange={() => toggle(t.value)} /> {t.label}
					</label>
				))}
				{form.errors.dietaryTags && (
					<p className="field-error">
						<span aria-hidden="true">✕ </span>
						<span>{form.errors.dietaryTags}</span>
					</p>
				)}
			</fieldset>
			<TextAreaField
				label="Allergen notes (optional)"
				hint={`For example: “Contains milk and wheat. Made in a kitchen that also handles peanuts.” Up to ${MAX_ALLERGEN_NOTES} characters. Leave empty if you have not confirmed; customers will see it as unknown.`}
				{...form.field('allergenNotes')}
			/>
		</>
	);
}
