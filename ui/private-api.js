// Keep request content, search terms and notification IDs out of URLs
export function privateApi(base, account) {
  return async (path, body, method = body ? "POST" : "GET") => {
    let response;
    try {
      response = await fetch(base + path, {
        method,
        credentials: "include",
        cache: "no-store",
        headers: {
          ...(body && { "Content-Type": "application/json" }),
          ...(account && { "X-CourseHub-Account": account }),
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Error("Couldn't connect. Try again.");
    }
    const data = await response.json().catch(() => null);
    if (response.status === 401) window.location.reload();
    if (!response.ok || !data) {
      const retry = response.headers.get("Retry-After");
      const message = retry
        ? "Try again in " + retry + " seconds."
        : data?.message || "Something went wrong. Try again.";
      throw Object.assign(new Error(message), { status: response.status });
    }
    return data;
  };
}
