import { useEffect, useState } from "react";
import { getJson } from "./api";
import { OAUTH } from "./endpoints";

export interface SessionUser {
    email: string;
}

export function useSession() {
    const [user, setUser] = useState<SessionUser | null>(null);
    const [checked, setChecked] = useState(false);

    useEffect(() => {
        let active = true;

        async function check() {
            const result = await getJson<SessionUser>(`${OAUTH}/me`);
            if (!active) return;
            if (result.status === "ok") {
                setUser(result.data);
                setChecked(true);
            } else if (result.status === "unauthorized") {
                setUser(null);
                setChecked(true);
            }
        }

        check();
        return () => {
            active = false;
        };
    }, []);

    return { user, checked };
}
