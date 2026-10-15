import { createFileRoute, Link, useNavigate, redirect } from '@tanstack/react-router'
import { useState } from "react";

export const Route = createFileRoute('/register')({
    beforeLoad: async () => {
        let loggedIn = false
        try {
            const res = await fetch('api/oauth/me')
            loggedIn = res.ok
        } catch {}
        if (loggedIn) throw redirect({ to: '/me' })
    },
    component: RegisterPage,
})

function RegisterPage() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<boolean>(false);

    const registerAccount = async (event: React.SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        setError(null)
        setBusy(true)
        
        try {
            const res = await fetch('/api/oauth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            })
            if (res.status === 201) {
                navigate({ to: '/login' });
            } else if (res.status === 409) {
                setError('email already used');
            } else if (res.status === 422) {
                setError('invalid email or password');
            } else {
                setError('error, try again');
            }
        } catch {
        setError('server down')
        } finally {
            setBusy(false)
        }
            
    }
    return (
        <div className="flex flex-col max-w-sm mx-auto min-h-screen justify-center">
            <Link to="/" className='absolute top-0 right-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4'>home →</Link>
            <div className='shadow-xl text-ctp-text bg-ctp-mantle outline outline-[clamp(1px,0.1cqw,2px)] outline-ctp-surface0 p-17 rounded-3xl'>
                <div className='flex items-baseline justify-between w-full'>
                    <h1 className='text-3xl font-bold '>register</h1>
                    <Link to="/login" className='text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4'>login →</Link>
                </div>
                <form onSubmit={registerAccount} className='flex flex-col gap-2'>
                    <input className='border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light' id="email" type="text" value={email} autoComplete='off' required autoFocus placeholder='email' onChange={(e) => setEmail(e.target.value)}/>
                    <input className='border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light' id="password" type="password" value={password} autoComplete='off' required placeholder='•••••••••••••' minLength={8} maxLength={128} onChange={(e) => setPassword(e.target.value)}/>
                    <button className='text-light text-ctp-crust bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 font-semibold py-2 rounded-lg' type='submit' disabled={busy}>login</button>
                </form>
                {error && <p className='text-md font-thin text-ctp-flamingo-600'>{error}</p>}
            </div>
        </div>
    )
}


