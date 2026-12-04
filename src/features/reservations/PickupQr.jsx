import { QRCodeSVG } from 'qrcode.react';

/**
 * The pickup code as a QR code (Feature 14), always together with the code as text: people who cannot scan,
 * or whose vendor cannot use a camera, still collect their food by reading the code out.
 * The code is always drawn dark on white so every scanner can read it, in light and dark themes alike.
 */
export default function PickupQr({ code }) {
	return (
		<figure className="pickup-qr">
			<div role="img" aria-label={`QR code for pickup code ${code}`}>
				<QRCodeSVG value={code} size={192} level="M" marginSize={4} bgColor="#ffffff" fgColor="#000000" />
			</div>
			<figcaption className="muted">Show this at the counter, or read out the code.</figcaption>
		</figure>
	);
}
