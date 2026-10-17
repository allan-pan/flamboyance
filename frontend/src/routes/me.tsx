import { createFileRoute, useNavigate, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

export const Route = createFileRoute('/me')({
  	component: PortfolioPage,
})

interface Account {
 	email: string
}

interface Trade {
	id: string
	symbol: string
	trade: 'buy' | 'sell'
	quantity: string 
	price: string
	commission: string
  	currency: string
	trade_date: string
	created_at: string
}

function today(): string {
  	return new Date().toLocaleDateString('en-CA') 
}

function AccountCard({ email, onLogout, busy }: { email: string; onLogout: () => void; busy: boolean }) {
  return (
    <div className="w-full p-6 rounded-2xl bg-ctp-mantle shadow-xl border border-ctp-surface0 flex flex-col items-center text-center space-y-4">
		<h1 className="text-2xl font-bold text-ctp-flamingo">portfolio</h1>
		<p className="text-sm font-medium text-ctp-subtext1 bg-ctp-base px-3 py-1.5 rounded-full border border-ctp-surface1">
			{email}
		</p>
		<button
			onClick={onLogout}
			disabled={busy}
			className="text-light text-ctp-crust bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 w-full font-semibold py-2 rounded-lg disabled:opacity-50">
			log out
		</button>
    </div>
  )
}

function PortfolioPage() {
	const navigate = useNavigate()
 
	const [account, setAccount] = useState<Account | null>(null)
	const [accountError, setAccountError] = useState<string | null>(null)
	const [loggingOut, setLoggingOut] = useState(false)
	
	const [trades, setTrades] = useState<Trade[]>([])
	const [tradeError, setTradeError] = useState<string | null>(null)
	
	const [symbol, setSymbol] = useState('')
	const [trade, setTrade] = useState<'buy' | 'sell'>('buy')
	const [quantity, setQuantity] = useState('')
	const [price, setPrice] = useState('')
	const [tradeDate, setTradeDate] = useState(today())
	const [commission, setCommission] = useState('0')
	const [submitting, setSubmitting] = useState(false)

	useEffect(() => {
		async function loadAccount() {
			try {
				const response = await fetch('/api/oauth/me')
				if (response.status == 401) {
					navigate({ to: '/login' })
					return
				}
				if (!response.ok) throw new Error(String(response.status))
				setAccount(await response.json())
			} catch {
				setAccountError('account not found')
			}
			
  		}
		loadAccount()
	}, [navigate])

	useEffect(() => {
		async function loadTrades() {
			try {
				const response = await fetch('/api/trades')
				if (response.status === 401) {
					navigate({ to: '/login' })
					return
				}
				if (response.ok) setTrades(await response.json())
			} catch {
				setTradeError('trades not loaded')
			}
		}
		loadTrades()
	}, [navigate])

	async function handleAddTrade(e: React.SubmitEvent<HTMLFormElement>) {
		e.preventDefault()
		setTradeError(null)
		setSubmitting(true)
		try {
			const res = await fetch('api/trades', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ symbol, trade, quantity, price, commission, trade_date: tradeDate }),
			})
			if (res.status === 401) {
				navigate({ to: '/login' })
				return
			}
			if (!res.ok) {
				const body = await res.json()
				setTradeError(typeof body.detail === 'string' ? body.detail : 'trade error')
				return
			}
			const created: Trade = await res.json()
			setTrades((previous) =>
				[created, ...previous].sort(
					(a, b) =>
					b.trade_date.localeCompare(a.trade_date) || b.created_at.localeCompare(a.created_at),
				),
			)
			setQuantity('')
			setPrice('')
			setCommission('0')
			setTradeDate('')
		} catch {
			setTradeError('server error')
		} finally {
			setSubmitting(false)
		}
	}

	async function handleDeleteTrade(tradeId: string) {
    	setTradeError(null)
		try {
			const res = await fetch(`api/trades/${tradeId}`, { method: 'DELETE' })
			if (res.status === 401) {
				navigate({ to: '/login' })
				return
			}
			if (!res.ok) {
				const body = await res.json()
				setTradeError(typeof body.detail === 'string' ? body.detail : 'could not delete the trade')
				return
			}
			setTrades((previous) => previous.filter((trade) => trade.id !== tradeId))
		} catch {
			setTradeError('server error')
		}
	}

	async function logout() {
		setLoggingOut(true)
		await fetch('/api/oauth/logout', {method: 'POST'})
		setLoggingOut(false)
		navigate({ to: '/' })
	}

	if (accountError) return <p>{accountError}</p>
	if (!account) return <p>loading..</p>

  	const inputClass = 'rounded-lg border border-ctp-surface1 bg-ctp-base px-2 py-2.5 text-xs text-ctp-text'

return (
    <div className="flex min-h-screen flex-col items-center px-4 pt-30 text-ctp-text">
        <Link to="/acb" className="absolute top-0 right-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900" >acb →</Link>
		<Link to="/" className="absolute top-0 left-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900">← home</Link>
        <div className="w-full max-w-2xl space-y-8">
            <AccountCard email={account.email} onLogout={logout} busy={loggingOut} />
            <section className="space-y-3">
                <h2 className="text-lg font-semibold">add a trade</h2>
                <form onSubmit={handleAddTrade} className="grid grid-cols-2 gap-3">
                    <input 
                        placeholder="symbol" 
                        value={symbol} 
                        onChange={(e) => setSymbol(e.target.value)} 
                        required 
                        className={inputClass} 
                    />
                    <select 
                        value={trade} 
                        onChange={(e) => setTrade(e.target.value as 'buy' | 'sell')} 
                        className={inputClass} 
                    >
                        <option value="buy">buy</option>
                        <option value="sell">sell</option>
                    </select>
                    <input 
                        placeholder="quantity" 
                        inputMode="decimal" 
                        value={quantity} 
                        onChange={(e) => setQuantity(e.target.value)} 
                        required 
                        className={inputClass} 
                    />
                    <input 
                        placeholder="price" 
                        inputMode="decimal" 
                        value={price} 
                        onChange={(e) => setPrice(e.target.value)} 
                        required 
                        className={inputClass} 
                    />
					<input
						placeholder="commission"
						inputMode="decimal"
						value={commission}
						onChange={(e) => setCommission(e.target.value)}
						required
						className={inputClass}
					/>
                    <input 
                        type="date" 
                        value={tradeDate} 
						lang="en-GB"
                        onChange={(e) => setTradeDate(e.target.value)} 
						onClick={(e) => e.currentTarget.showPicker?.()}
                        max={today()} 
                        required 
                        className={inputClass} 
                    />
                    <button 
                        type="submit" 
                        disabled={submitting} 
                        className="text-light text-ctp-crust bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 col-span-2 rounded-lg py-2 font-semibold disabled:opacity-50" 
                    >
                        {submitting ? 'adding…' : 'add trade'}
                    </button>
                </form>
                {tradeError && <p className="text-red-500">{tradeError}</p>}
            </section>
            <section className="space-y-3">
                <h2 className="text-lg font-semibold">trades</h2>
				<div className="max-h-130 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
					<table className="w-full text-left text-sm">
						<thead className="sticky top-0 bg-ctp-base">
							<tr className="border-b border-ctp-surface1">
								<th className="py-2">date</th>
								<th>symbol</th>
								<th>trade</th>
								<th className="text-right">quantity</th>
								<th className="text-right">price</th>
								<th className="text-right">commission</th>
                				<th className="text-right">currency</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							{trades.map((t) => (
								<tr key={t.id} className="border-b border-ctp-surface0">
									<td className="py-2">{t.trade_date}</td>
									<td>{t.symbol}</td>
									<td className={t.trade === 'buy' ? 'text-ctp-green-600' : 'text-ctp-red-600'}>
										{t.trade}
									</td>
									<td className="text-right">{Number(t.quantity).toFixed(4)}</td>
									<td className="text-right">{Number(t.price).toFixed(2)}</td>
									<td className="text-right">{Number(t.commission).toFixed(2)}</td>
                  					<td className="text-right">{t.currency}</td>
									<td className="text-right">
										<button onClick={() => handleDeleteTrade(t.id)} className="pl-2 text-sm text-ctp-red-500 hover:text-ctp-red-700">×</button>
									</td>
								</tr>
								
							))}
						</tbody>
					</table>
				</div>
            </section>
        </div>
    </div>
)}