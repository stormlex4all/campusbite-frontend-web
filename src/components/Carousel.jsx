import { useRef, useState } from "react";
import config from "../config";
import "../styles/carousel.css";

/**
 * Swipeable photo carousel. Uses native scroll-snap, so touch swipe, trackpad and
 * keyboard scrolling work with no drag code. Arrows and dots are extra ways in.
 * images: [{ id, url, alt }]; renderAction(img) optionally adds a control under a slide.
 */
export default function Carousel({
	images = [],
	label = "Photos",
	renderAction,
}) {
	const trackRef = useRef(null);
	const [index, setIndex] = useState(0);
	const count = images.length;
	if (count === 0) return null;

	const goTo = (i) => {
		const next = Math.max(0, Math.min(count - 1, i));
		const el = trackRef.current;
		const reduce =
			typeof window.matchMedia === "function" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		el?.scrollTo?.({
			left: next * el.clientWidth,
			behavior: reduce ? "auto" : "smooth",
		});
		setIndex(next);
	};
	const onScroll = (e) => {
		const { scrollLeft, clientWidth } = e.currentTarget;
		if (clientWidth) setIndex(Math.round(scrollLeft / clientWidth));
	};
	const onKeyDown = (e) => {
		if (e.key === "ArrowRight") {
			e.preventDefault();
			goTo(index + 1);
		}
		if (e.key === "ArrowLeft") {
			e.preventDefault();
			goTo(index - 1);
		}
	};

	return (
		<section
			className="carousel"
			role="group"
			aria-roledescription="carousel"
			aria-label={label}
		>
			<div
				className="carousel-track"
				ref={trackRef}
				onScroll={onScroll}
				onKeyDown={onKeyDown}
				tabIndex={0}
			>
				{images.map((img, i) => (
					<figure
						className="carousel-slide"
						key={img.url}
						role="group"
						aria-roledescription="slide"
						aria-label={`Photo ${i + 1} of ${count}`}
					>
						<img
							src={config.assetUrl(img.url)}
							alt={img.alt || ""}
							loading={i === 0 ? "eager" : "lazy"}
							draggable="false"
						/>
						{renderAction && (
							<figcaption>{renderAction(img)}</figcaption>
						)}
					</figure>
				))}
			</div>
			{count > 1 && (
				<>
					<button
						type="button"
						className="carousel-nav prev"
						onClick={() => goTo(index - 1)}
						disabled={index === 0}
						aria-label="Previous photo"
					>
						‹
					</button>
					<button
						type="button"
						className="carousel-nav next"
						onClick={() => goTo(index + 1)}
						disabled={index === count - 1}
						aria-label="Next photo"
					>
						›
					</button>
					<div className="carousel-dots">
						{images.map((img, i) => (
							<button
								key={img.url}
								type="button"
								onClick={() => goTo(i)}
								aria-label={`Show photo ${i + 1}`}
								aria-current={i === index ? "true" : undefined}
							/>
						))}
					</div>
					<p className="visually-hidden" aria-live="polite">
						Photo {index + 1} of {count}
					</p>
				</>
			)}
		</section>
	);
}
