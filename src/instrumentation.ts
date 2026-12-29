export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { recoverMailBatches } = await import("./lib/creator-mail");
    await recoverMailBatches().catch(() => undefined);
    const { startGiftFulfillmentSync } = await import("./lib/gift-sync");
    startGiftFulfillmentSync();
  }
}
