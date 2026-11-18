import { redirect, type useNavigate } from "@tanstack/react-router";
import { demoOverlayHeader, DEMO_OVERLAY_HEADER } from "./demoOverlay";
import { OAUTH, TRADES } from "./endpoints";

type Navigate = ReturnType<typeof useNavigate>;

export type JsonResult<T> =
    | { status: "ok"; data: T }
    | { status: "unauthorized" }
    | { status: "failed" };

export async function redirectIfAuthed(): Promise<void> {
    const result = await getJson<unknown>(`${OAUTH}/me`);
    if (result.status === "ok") throw redirect({ to: "/me" });
}

let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = fetch(`${OAUTH}/refresh`, { method: "POST" })
        .then((res) => res.ok)
        .catch(() => false)
        .finally(() => {
            refreshInFlight = null;
        });
    return refreshInFlight;
}

export async function apiFetch(
    url: string,
    init?: RequestInit,
): Promise<Response> {
    const headers = new Headers(init?.headers);
    if (url.startsWith(TRADES)) {
        headers.set(DEMO_OVERLAY_HEADER, demoOverlayHeader());
    }
    const request: RequestInit = { ...init, headers };
    const res = await fetch(url, request);
    if (res.status !== 401) return res;
    const refreshed = await refreshSession();
    if (!refreshed) return res;
    return fetch(url, request);
}

export async function getJson<T>(url: string): Promise<JsonResult<T>> {
    try {
        const res = await apiFetch(url);
        if (res.status === 401) return { status: "unauthorized" };
        if (res.ok) return { status: "ok", data: (await res.json()) as T };
    } catch {}
    return { status: "failed" };
}

export function redirectIfUnauthorized(
    navigate: Navigate,
    ...responses: Response[]
): boolean {
    if (!responses.some((res) => res.status === 401)) return false;
    navigate({ to: "/login" });
    return true;
}
