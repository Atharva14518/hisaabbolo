// Only prefill a single explicit numeric amount. Keep the original words for review.
export function dictatedFields(transcript) {
  const text = transcript.replace(/[०-९]/g, (d) =>
    String(d.charCodeAt(0) - 0x966),
  );
  const amounts = text.match(/\d[\d,]*(?:\.\d+)?/g) || [];
  const customer = text.match(/^\s*(.{1,60}?)\s+(?:ko|ne|को|ने)\s/i);
  const payment = /payment|paid|भुगतान|जमा|दे दिए|de diye/i.test(text);
  const expense = /expense|kharch|खर्च/i.test(text);
  const credit = /udhaar|udhar|उधार|credit/i.test(text);
  return {
    transcript,
    customer_name: customer?.[1]?.trim() || "",
    amount_inr: amounts.length === 1 ? amounts[0].replaceAll(",", "") : "",
    type:
      [payment, expense, credit].filter(Boolean).length === 1
        ? payment
          ? "payment"
          : expense
            ? "expense"
            : "udhaar"
        : "",
  };
}
