export const nextInvoiceNumber = (existingNumbers: readonly unknown[]) => {
  const highestNumber = existingNumbers.reduce<number>((highest, value) => {
    const match = String(value ?? "").trim().match(/^JGT(\d+)$/i);
    if (!match) return highest;
    const sequence = Number(match[1]);
    return Number.isSafeInteger(sequence) ? Math.max(highest, sequence) : highest;
  }, 0);

  return `JGT${String(highestNumber + 1).padStart(3, "0")}`;
};
