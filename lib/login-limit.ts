/**
 * 관리자 로그인 시도 제한: 같은 방문자 IP에서 5번 틀리면 10분 동안 막는다.
 * 방문자 IP는 Cloudflare가 채우는 CF-Connecting-IP를 쓴다.
 * 컨테이너 한 대로 도는 사이트라 메모리 카운터로 충분하다(재시작하면 초기화).
 */
const MAX_FAILURES = 5;
const LOCK_MS = 10 * 60 * 1000;

type Entry = { failures: number; since: number; lockedUntil: number };
const entries = new Map<string, Entry>();

export function visitorIp(h: { get(name: string): string | null }) {
  return h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** 잠겨 있으면 남은 시간(분), 아니면 0 */
export function loginLockedMinutes(ip: string, now = Date.now()) {
  const entry = entries.get(ip);
  return entry && entry.lockedUntil > now ? Math.ceil((entry.lockedUntil - now) / 60000) : 0;
}

export function recordLoginFailure(ip: string, now = Date.now()) {
  if (entries.size > 5000) {
    for (const [key, e] of entries) if (e.lockedUntil <= now && now - e.since > LOCK_MS) entries.delete(key);
  }
  let entry = entries.get(ip);
  if (!entry || now - entry.since > LOCK_MS) entry = { failures: 0, since: now, lockedUntil: 0 };
  entry.failures += 1;
  if (entry.failures >= MAX_FAILURES) {
    entry.failures = 0;
    entry.since = now;
    entry.lockedUntil = now + LOCK_MS;
  }
  entries.set(ip, entry);
}

export function clearLoginFailures(ip: string) {
  entries.delete(ip);
}
