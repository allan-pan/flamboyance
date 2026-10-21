import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getJson } from "./api";
import { OAUTH } from "./endpoints";

export interface SessionUser {
    email: string;
}

export function useSession() {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const [user, setUser] = useState<SessionUser | null>(null);
    const [checked, setChecked] = useState(false);

    useEffect(() => {
        let active = true;

        async function check() {
            const found = await getJson<SessionUser>(`${OAUTH}/me`);
            if (active) {
                setUser(found);
                setChecked(true);
            }
        }

        check();
        return () => {
            active = false;
        };
    }, [pathname]);

    return { user, checked };
}
