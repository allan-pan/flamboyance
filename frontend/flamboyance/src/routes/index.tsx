import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useRef } from 'react'

export const Route = createFileRoute('/')({
    component: Search,
})


function Search() {
    const inputRef = useRef<HTMLInputElement>(null)
    const navigate = useNavigate()

    function redirectToQuote(event: React.SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        const symbol = inputRef.current?.value ?? ''
        navigate({ to: '/quote/$symbol', params: { symbol } })
    }

    return (
        <form className="text-sm flex h-screen items-center justify-center" onSubmit={redirectToQuote}>
            <input className="w-23 text-ctp-text bg-ctp-surface1 rounded-xs px-2 py-1 mr-2 text" autoFocus autoComplete="off" type="text" id="symbol" placeholder="symbol..." ref={inputRef}/>
            <button className="text-ctp-overlay2 bg-ctp-flamingo-100 hover:bg-ctp-flamingo-500 px-2 py-1 rounded-xs" type="submit">go</button>
        </form>
    )
}