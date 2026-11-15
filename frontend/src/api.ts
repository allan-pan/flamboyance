import { redirect, type useNavigate } from "@tanstack/react-router";
import { OAUTH } from "./endpoints";

type Navigate = ReturnType<typeof useNavigate>;

export type JsonResult<T> =
    | { status: "ok"; data: T }
    | { status: "unauthorized" }
    | { status: "failed" };

export async function redirectIfAuthed(): Promise<void> {
    const result = await getJson<unknown>(`${OAUTH}/me`);
    if (result.status === "ok") throw redirect({ to: "/me" });
}

export async function getJson<T>(url: string): Promise<JsonResult<T>> {
    try {
        const res = await fetch(url);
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
