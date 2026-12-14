export function describeError(error) {
  const seen = new Set();
  let timedOut = false;
  for (let current = error; current && !seen.has(current) && seen.size < 5; current = current.cause) {
    seen.add(current);
    timedOut ||= current.name === "AbortError" || current.name === "TimeoutError";
    const status = [current.statusCode, current.status, current.response?.status]
      .find((value) => Number.isInteger(value) && value >= 400 && value <= 599);
    if (status) {
      let reason = "Upstream request was rejected";
      if (status === 429) reason = "Upstream rate limit or quota exceeded";
      else if (status === 401 || status === 403) reason = "Upstream authentication or permission failure";
      else if (status === 408 || status === 504) reason = "Upstream request timed out";
      else if (status >= 500) reason = "Upstream service failed";
      return { status, reason };
    }
  }
  return { status: "unknown", reason: timedOut ? "Research request timed out" : "Research failed without an upstream HTTP status" };
}
