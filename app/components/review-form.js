"use client";

import { useActionState } from "react";
import { createReview } from "../actions";

export default function ReviewForm({ bookingId }) {
  const [state, formAction, isPending] = useActionState(createReview, {});

  return (
    <form action={formAction} className="review-form">
      <input type="hidden" name="booking_id" value={bookingId} />
      <fieldset className="star-rating">
        <legend>Penilaian Anda</legend>
        {[5, 4, 3, 2, 1].map((rating) => (
          <label key={rating}>
            <input type="radio" name="rating" value={rating} required disabled={isPending} />
            <span aria-hidden="true">★</span>
            <span className="visually-hidden">{rating} bintang</span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor="review-comment">Komentar (maksimal 500 karakter)</label>
        <textarea id="review-comment" name="komentar" maxLength={500} rows={4} disabled={isPending} />
      </div>
      {state?.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="form-actions">
        <button type="submit" disabled={isPending}>
          {isPending ? "Mengirim..." : "Kirim review"}
        </button>
      </div>
    </form>
  );
}
