import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { useState, type SyntheticEvent } from "react";

export const Route = createFileRoute('/login')({
    beforeLoad: async () => {
        let loggedIn = false
        try {
            const res = await fetch('api/oauth/me')
            loggedIn = res.ok
        } catch {}
        if (loggedIn) throw redirect({ to: '/me' })
    },
    component: LoginPage,
})

function LoginPage() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<boolean>(false);
    const loginAccount = async (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null)
        setBusy(true)

        try {
            const response = await fetch('/api/oauth/login', {
                method: 'POST',
                body: new URLSearchParams({ username: email, password, }),
            })
            if (response.status == 401) {
                setError('incorrect email or password')
                return                
            }
            if (!response.ok) {
                setError('something went wrong')
                return
            }
            navigate({ to: '/me'})
        } catch (error) {
            setError(String(error));
        } finally {
            setBusy(false)
        }
        

    }
    return (
        <div className="flex flex-col max-w-sm mx-auto min-h-screen justify-center">
            <Link to="/" className='absolute top-0 right-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4'>home →</Link>
            <div className='shadow-xl text-ctp-text bg-ctp-mantle outline outline-[clamp(1px,0.1cqw,2px)] outline-ctp-surface0 p-17 rounded-3xl'>
                <div className='flex items-baseline justify-between w-full'>
                    <h1 className='text-3xl font-bold '>login</h1>
                    <Link to="/register" className='text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4'>register →</Link>
                </div>
                <form onSubmit={loginAccount} className='flex flex-col gap-2'>
                    <input className='border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light' id="email" type="text" value={email} autoComplete='off' required autoFocus placeholder='email' onChange={(e) => setEmail(e.target.value)}/>
                    <input className='border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light' id="password" type="password" value={password} autoComplete='off' required placeholder='•••••••••••••' minLength={8} maxLength={128} onChange={(e) => setPassword(e.target.value)}/>
                    <button className='text-light text-ctp-crust bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 font-semibold py-2 rounded-lg' type='submit' disabled={busy}>login</button>
                </form>
                {error && <p className='text-sm font-thin text-ctp-flamingo-600'>{error}</p>}
            </div>
        </div>
    )
}


