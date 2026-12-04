/** The most portions one reservation can take (the server enforces the same limit). */
export const MAX_RESERVATION_QUANTITY = 10;

/** price x quantity in whole cents, so $4.50 x 3 is exactly $13.50. */
export const totalFor = (price, quantity) => (Math.round(price * 100) * quantity) / 100;

export const STATUS_LABELS = { active: 'Reserved', cancelled: 'Cancelled', collected: 'Collected', missed: 'Missed' };

/** The terms of the offer the customer is looking at, which the server checks again when reserving. */
export const termsOf = (offer) => ({ price: offer.price, pickupStart: offer.pickupStart, pickupEnd: offer.pickupEnd });
