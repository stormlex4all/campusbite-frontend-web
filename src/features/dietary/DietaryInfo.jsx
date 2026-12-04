import Alert from '../../components/Alert';
import { tagLabel } from './dietaryTags';

/**
 * What a customer sees about an item's food information (Feature 5).
 * Missing information is said out loud ("Unknown") with words, so it can never be mistaken for suitable or safe.
 * With `storeName` it adds the reminder that these are the store's statements, not guarantees.
 */
export default function DietaryInfo({ dietary, storeName, className = '' }) {
	const tags = dietary?.tags || [];
	const notes = dietary?.allergenNotes || '';
	return (
		<section className={`dietary ${className}`} aria-label="Dietary and allergen information">
			<dl>
				<dt>Dietary</dt>
				<dd>
					{tags.length ? (
						<ul className="tags">
							{tags.map((t) => (
								<li key={t} className="tag">
									{tagLabel(t)}
								</li>
							))}
						</ul>
					) : (
						<span className="unknown">Unknown: the store has not stated any dietary tags</span>
					)}
				</dd>
				<dt>Allergens</dt>
				<dd>{notes || <span className="unknown">Unknown: the store has not given allergen information</span>}</dd>
			</dl>
			{storeName && (
				<Alert tone="info" title="Check with the store if you are unsure">
					These details are statements by {storeName}. They are not certifications or guarantees. If you have an allergy or strict dietary need, confirm with the store before you reserve, especially when something is unknown.
				</Alert>
			)}
		</section>
	);
}
