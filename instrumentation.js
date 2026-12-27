// Next runs this once, when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.NEXT_PUBLIC_COPY) (await import("./lib/grid")).start();
}
