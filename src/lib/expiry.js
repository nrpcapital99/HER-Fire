export function expirySettings(mode, deadline, now = Date.now()) {
  if (mode !== "custom") return { expiresHours: Number(mode) || null };
  const expiresAt = new Date(deadline).getTime();
  if (!deadline || !Number.isFinite(expiresAt) || expiresAt <= now) {
    throw new Error("Choose a future expiry date and time.");
  }
  return { expiresAt };
}
