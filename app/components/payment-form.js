"use client";

import { useActionState } from "react";
import { recordPayment } from "../actions";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;

export default function PaymentForm({ bookingId, remaining, canRefund }) {
  const [state, formAction, isPending] = useActionState(recordPayment, {});

  return (
    <form action={formAction} className="ledger-form">
      <input type="hidden" name="booking_id" value={bookingId} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="payment-amount">Jumlah (Rp)</label>
          <input id="payment-amount" name="jumlah" type="number" min="1" step="1" required disabled={isPending} />
          <small>Sisa tagihan saat ini {formatCurrency(remaining)}.</small>
        </div>
        <div className="field">
          <label htmlFor="payment-type">Jenis transaksi</label>
          <select id="payment-type" name="tipe" defaultValue="deposit" disabled={isPending}>
            <option value="deposit">Deposit</option>
            <option value="pelunasan">Pelunasan</option>
            {canRefund && <option value="refund">Refund</option>}
          </select>
        </div>
        <div className="field">
          <label htmlFor="payment-method">Metode</label>
          <select id="payment-method" name="metode" defaultValue="tunai" disabled={isPending}>
            <option value="tunai">Tunai</option>
            <option value="transfer">Transfer</option>
            <option value="qris">QRIS</option>
            <option value="kartu">Kartu</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="payment-reference">Referensi transaksi (opsional)</label>
          <input id="payment-reference" name="referensi" maxLength={120} disabled={isPending} />
        </div>
        <div className="field full">
          <label htmlFor="payment-notes">Catatan (opsional)</label>
          <textarea id="payment-notes" name="catatan" maxLength={500} rows={3} disabled={isPending} />
        </div>
      </div>
      {state?.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="form-actions">
        <button type="submit" disabled={isPending}>
          {isPending ? "Menyimpan..." : "Simpan transaksi"}
        </button>
      </div>
    </form>
  );
}
