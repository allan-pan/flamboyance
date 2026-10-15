import { useEffect, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'

export interface SessionUser {
  email: string
}

export function useSession() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [user, setUser] = useState<SessionUser | null>(null)
  const [checked, setChecked] = useState(false)

    useEffect(() => {
        let active = true

        async function check() {
            let found: SessionUser | null = null
            try {
                const res = await fetch('/api/oauth/me')
                if (res.ok) found = await res.json()
            } catch {
            }
            if (active) {
                setUser(found)
                setChecked(true)
            }
        }

        check()
        return () => {
            active = false
        }
    }, [pathname])

    return { user, checked }
}