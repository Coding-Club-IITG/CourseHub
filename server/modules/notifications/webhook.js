export function webhook(value) {
  const match =
    /^https:\/\/discord\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/[\w.-]+$/.exec(
      value?.trim(),
    );
  return match ? { url: match[0], id: match[1] } : null;
}

export async function verifyWebhook(hook, request) {
  try {
    const response = await request(hook.url, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return (await response.json()).id === hook.id;
    await response.body?.cancel();
  } catch {
    // Do not log the URL or webhook metadata
  }
  return false;
}

async function retryDelay(response) {
  const header = response.headers.get("Retry-After");
  let seconds = Number(header);
  if (Number.isNaN(seconds)) seconds = (Date.parse(header) - Date.now()) / 1000;
  if (!(seconds > 0) && response.status === 429) {
    const body = await response.json().catch(() => null);
    seconds = Number(body?.retry_after);
  }
  if (Number.isFinite(seconds) && seconds > 0 && seconds < 86400000)
    return Math.ceil(seconds * 1000);
  return response.status === 429 ? 60000 : 0;
}

export async function postWebhook(hook, message, request, signal) {
  let response;
  try {
    response = await request(hook.url + "?wait=true", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: message.content,
        allowed_mentions: { parse: [] },
      }),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    if (response.ok) return { status: "sent" };
    const code = response.status;
    const retryable = code === 429 || code === 408 || code >= 500;
    return {
      status: retryable ? "retry" : "failed",
      reason: "http-" + code,
      retryAfter: retryable ? await retryDelay(response) : 0,
    };
  } catch {
    return { status: "retry", reason: "unconfirmed" };
  } finally {
    if (response && !response.bodyUsed)
      await response.body?.cancel().catch(() => {});
  }
}
