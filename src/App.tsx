import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from './lib/supabase'
import { Auth } from './components/Auth'
import { Board } from './components/Board'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!isConfigured) {
    return (
      <div className="auth">
        <div className="auth-card">
          <h1>Almost there</h1>
          <p>
            Copy <code>.env.example</code> to <code>.env</code> and fill in your Supabase project URL and anon key, then
            restart the dev server. See the README for the full steps.
          </p>
        </div>
      </div>
    )
  }

  if (session === undefined) return <div className="splash" />
  if (!session) return <Auth />
  // key: remount (and reload the right offline cache) if a different user signs in
  return <Board key={session.user.id} userId={session.user.id} email={session.user.email} />
}
