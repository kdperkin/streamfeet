"use client";

/** Send a signed-out visitor to log in, then bring them back to this page to finish buying. */
export function signInToBuy() {
  const next = location.pathname + location.search;
  location.href = `/login?notice=buy&next=${encodeURIComponent(next)}`;
}
