import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import Alert from '../../components/Alert';
import Button from '../../components/Button';

/**
 * Scan a pickup QR code with the device camera (Feature 14).
 * Calls onCode(text) once with the decoded text, then stops the camera. The camera is also stopped when the
 * scanner closes or the page is left. If the camera is blocked or missing, it says so and the vendor types the code instead.
 */
export default function QrScanner({ onCode, onClose }) {
	const video = useRef(null);
	const [state, setState] = useState('starting'); // starting | scanning | unavailable
	const [message, setMessage] = useState('');
	const onCodeRef = useRef(onCode);
	onCodeRef.current = onCode;

	useEffect(() => {
		let stream = null;
		let frame = 0;
		let stopped = false;
		const canvas = document.createElement('canvas');

		const stop = () => {
			stopped = true;
			cancelAnimationFrame(frame);
			if (stream) stream.getTracks().forEach((t) => t.stop());
		};
		const tick = () => {
			if (stopped) return;
			const el = video.current;
			if (el && el.readyState >= 2 && el.videoWidth > 0) {
				canvas.width = el.videoWidth;
				canvas.height = el.videoHeight;
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
				const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
				const found = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
				if (found?.data) {
					stop();
					onCodeRef.current(found.data);
					return;
				}
			}
			frame = requestAnimationFrame(tick);
		};

		(async () => {
			if (!navigator.mediaDevices?.getUserMedia) {
				setState('unavailable');
				setMessage('This browser cannot use the camera here. Type the pickup code instead.');
				return;
			}
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
			} catch (err) {
				if (stopped) return;
				setState('unavailable');
				setMessage(
					err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
						? 'Camera access was blocked. Allow the camera for this site in your browser, or type the pickup code instead.'
						: 'No camera could be started. Type the pickup code instead.',
				);
				return;
			}
			if (stopped) {
				stream.getTracks().forEach((t) => t.stop());
				return;
			}
			const el = video.current;
			el.srcObject = stream;
			try {
				await el.play();
			} catch {
				// autoplay can be refused; the frames still arrive once the video plays
			}
			setState('scanning');
			frame = requestAnimationFrame(tick);
		})();

		return stop;
	}, []);

	return (
		<div className="scanner">
			{state === 'unavailable' ? (
				<Alert tone="warning">{message}</Alert>
			) : (
				<>
					<video ref={video} muted playsInline aria-label="Camera view for scanning the pickup QR code" />
					<p className="hint" role="status">
						{state === 'starting' ? 'Starting the camera…' : 'Hold the customer’s QR code in front of the camera.'}
					</p>
				</>
			)}
			<Button variant="secondary" onClick={onClose}>
				Close camera
			</Button>
		</div>
	);
}
