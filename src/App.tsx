import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  LayoutDashboard, Activity, Settings, LogOut, Menu, X, Sun, Moon,
  Save, ShieldCheck, Users, Wallet, AlertTriangle, Lock, TrendingUp, TrendingDown
} from 'lucide-react';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const AtisLogo = ({ className = "w-8 h-8" }) => (
  <svg className={className} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 10L90 90H70L50 50L30 90H10L50 10Z" fill="currentColor"/>
    <circle cx="50" cy="70" r="10" fill="#3b82f6"/>
  </svg>
);

function monthStartISO() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return start.toISOString();
}

function calcRate(rows: any[]) {
  if (!rows.length) return { total: 0, wins: 0, losses: 0, winRate: 0, lossRate: 0 };
  const wins = rows.filter(r => Number(r.pnl_abs) > 0).length;
  const losses = rows.filter(r => Number(r.pnl_abs) <= 0).length;
  const total = rows.length;
  return {
    total,
    wins,
    losses,
    winRate: (wins / total) * 100,
    lossRate: (losses / total) * 100,
  };
}

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [currentTab, setCurrentTab] = useState<'dashboard' | 'history' | 'settings' | 'admin'>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [positions, setPositions] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);

  // Global monthly stats (all users)
  const [globalStats, setGlobalStats] = useState({ total: 0, wins: 0, losses: 0, winRate: 0, lossRate: 0 });
  // Personal monthly stats
  const [myStats, setMyStats] = useState({ total: 0, wins: 0, losses: 0, winRate: 0, lossRate: 0 });

  // Settings
  const [exnessAccount, setExnessAccount] = useState('');
  const [exnessPassword, setExnessPassword] = useState('');
  const [exnessServer, setExnessServer] = useState('Exness-MT5Trial9');
  const [accountMode, setAccountMode] = useState<'demo' | 'live'>('demo');
  const [accountBalance, setAccountBalance] = useState(0);
  const [accountCurrency, setAccountCurrency] = useState('USD');
  const [brokerConnected, setBrokerConnected] = useState(false);
  const [subscriptionExpires, setSubscriptionExpires] = useState<string | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setSession(session));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) {
      loadUserSettings();
      fetchData();

      const channel = supabase.channel('db-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'paper_positions' }, () => fetchData())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'paper_trades' }, () => fetchData())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_settings' }, () => fetchData())
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [session]);

  async function loadUserSettings() {
    const { data } = await supabase.from('user_settings').select('*').eq('user_id', session.user.id).single();
    if (data) {
      setIsAdmin(!!data.is_admin);
      setExnessAccount(data.exness_account || '');
      setExnessServer(data.exness_server || 'Exness-MT5Trial9');
      setAccountMode(data.account_mode || 'demo');
      setAccountBalance(data.account_balance || 0);
      setAccountCurrency(data.account_currency || 'USD');
      setBrokerConnected(!!data.broker_connected);
      setSubscriptionExpires(data.subscription_expires_at || null);
      setMustChangePassword(!!data.must_change_password);
    }
  }

  async function fetchData() {
    const start = monthStartISO();

    // Global monthly trades (all users combined)
    const { data: globalTrades } = await supabase
      .from('paper_trades')
      .select('*')
      .gte('exit_time', start);
    if (globalTrades) setGlobalStats(calcRate(globalTrades));

    // Personal monthly trades
    const { data: myTrades } = await supabase
      .from('paper_trades')
      .select('*')
      .eq('user_id', session.user.id)
      .gte('exit_time', start)
      .order('exit_time', { ascending: false });
    if (myTrades) {
      setTrades(myTrades);
      setMyStats(calcRate(myTrades));
    }

    // Personal positions
    const { data: pos } = await supabase
      .from('paper_positions')
      .select('*')
      .eq('user_id', session.user.id);
    if (pos) setPositions(pos);

    // Settings refresh
    const { data: settings } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', session.user.id)
      .single();
    if (settings) {
      setAccountBalance(settings.account_balance || 0);
      setAccountCurrency(settings.account_currency || 'USD');
      setBrokerConnected(!!settings.broker_connected);
      setSubscriptionExpires(settings.subscription_expires_at || null);
      setMustChangePassword(!!settings.must_change_password);
    }

    if (isAdmin) {
      const { data: users } = await supabase.from('user_settings').select('*');
      if (users) setAllUsers(users);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) return alert("Password must be at least 8 characters.");
    if (newPassword !== confirmPassword) return alert("Passwords do not match.");

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return alert(error.message);

    await supabase.from('user_settings')
      .update({ must_change_password: false })
      .eq('user_id', session.user.id);

    setMustChangePassword(false);
    alert("Password updated successfully! You may now connect your broker.");
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    const { error } = await supabase.from('user_settings').upsert({
      user_id: session.user.id,
      exness_account: exnessAccount,
      exness_password: exnessPassword,
      exness_server: exnessServer,
      account_mode: accountMode,
      broker_connected: true,
    }, { onConflict: 'user_id' });
    setIsSaving(false);
    if (error) alert("Error saving: " + error.message);
    else {
      setBrokerConnected(true);
      alert(`Settings saved! The bot will now connect to your ${accountMode.toUpperCase()} account.`);
    }
  }

  const bgMain = isDarkMode ? 'bg-[#0a0a0a]' : 'bg-gray-50';
  const bgCard = isDarkMode ? 'bg-[#141414]' : 'bg-white';
  const bgHover = isDarkMode ? 'hover:bg-[#1a1a1a]' : 'hover:bg-gray-100';
  const textMain = isDarkMode ? 'text-gray-300' : 'text-gray-800';
  const textHeading = isDarkMode ? 'text-white' : 'text-gray-900';
  const textMuted = isDarkMode ? 'text-gray-500' : 'text-gray-500';
  const borderColor = isDarkMode ? 'border-gray-800' : 'border-gray-200';
  const inputBg = isDarkMode ? 'bg-[#0a0a0a]' : 'bg-gray-50';

  const isSubscriptionExpired = subscriptionExpires
    ? new Date(subscriptionExpires) < new Date()
    : false;

  // --- LOGIN SCREEN ---
  if (!session) {
    return (
      <div className={`min-h-screen ${bgMain} flex items-center justify-center p-4 transition-colors`}>
        <form onSubmit={handleLogin} className={`${bgCard} p-8 rounded-2xl shadow-2xl border ${borderColor} w-full max-w-sm`}>
          <div className="flex justify-center mb-6 text-blue-600"><AtisLogo className="w-12 h-12" /></div>
          <h2 className={`text-2xl font-bold mb-2 text-center tracking-tight ${textHeading}`}>ATIS Terminal</h2>
          <p className={`${textMuted} text-xs text-center mb-6`}>Access is invite-only via Telegram Bot</p>
          <input type="email" placeholder="Email" className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg mb-4 ${textMain} focus:outline-none focus:border-blue-500`} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" placeholder="Password" className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg mb-6 ${textMain} focus:outline-none focus:border-blue-500`} onChange={(e) => setPassword(e.target.value)} />
          <button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors">Sign In</button>
        </form>
      </div>
    );
  }

  // --- FORCED PASSWORD CHANGE SCREEN ---
  if (mustChangePassword) {
    return (
      <div className={`min-h-screen ${bgMain} flex items-center justify-center p-4`}>
        <form onSubmit={handleChangePassword} className={`${bgCard} p-8 rounded-2xl shadow-2xl border ${borderColor} w-full max-w-md`}>
          <div className="flex items-center gap-3 mb-4">
            <Lock className="text-yellow-500" size={28} />
            <h2 className={`text-2xl font-bold ${textHeading}`}>Change Password</h2>
          </div>
          <p className={`${textMuted} text-sm mb-6`}>
            You are using a temporary password. You must change it before connecting your trading account.
          </p>
          <input type="password" placeholder="New Password (min 8 chars)" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg mb-4 ${textMain}`} required />
          <input type="password" placeholder="Confirm New Password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg mb-6 ${textMain}`} required />
          <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg">Update Password</button>
        </form>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${bgMain} ${textMain} font-sans flex flex-col md:flex-row transition-colors duration-200`}>

      {/* Mobile Header */}
      <div className={`md:hidden flex justify-between items-center p-4 border-b ${borderColor} ${bgCard}`}>
        <div className="flex items-center gap-2 text-blue-600">
          <AtisLogo className="w-6 h-6" />
          <span className={`font-bold text-xl tracking-tight ${textHeading}`}>ATIS.</span>
        </div>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className={`${textHeading}`}>
          {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Sidebar */}
      <div className={`${isMobileMenuOpen ? 'block' : 'hidden'} md:block w-full md:w-64 border-r ${borderColor} p-6 flex flex-col ${bgCard} md:bg-transparent absolute md:relative z-50 h-full md:h-auto`}>
        <div className="hidden md:flex items-center gap-2 text-blue-600 mb-10">
          <AtisLogo className="w-8 h-8" />
          <h1 className={`text-2xl font-bold tracking-tight ${textHeading}`}>ATIS.</h1>
        </div>
        <nav className="space-y-2 flex-1 mt-4 md:mt-0">
          <button onClick={() => { setCurrentTab('dashboard'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${currentTab === 'dashboard' ? `bg-blue-600/10 text-blue-500 font-medium` : `${bgHover}`}`}>
            <LayoutDashboard size={20} /><span>Dashboard</span>
          </button>
          <button onClick={() => { setCurrentTab('history'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${currentTab === 'history' ? `bg-blue-600/10 text-blue-500 font-medium` : `${bgHover}`}`}>
            <Activity size={20} /><span>Trade History</span>
          </button>
          <button onClick={() => { setCurrentTab('settings'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${currentTab === 'settings' ? `bg-blue-600/10 text-blue-500 font-medium` : `${bgHover}`}`}>
            <Settings size={20} /><span>Settings</span>
          </button>
          {isAdmin && (
            <button onClick={() => { setCurrentTab('admin'); setIsMobileMenuOpen(false); }} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${currentTab === 'admin' ? `bg-red-600/10 text-red-500 font-medium` : `${bgHover}`}`}>
              <ShieldCheck size={20} /><span>Admin Panel</span>
            </button>
          )}
        </nav>

        <div className={`mt-auto pt-6 border-t ${borderColor} space-y-2`}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} className={`w-full flex items-center space-x-3 p-3 rounded-lg ${bgHover} transition-colors`}>
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
            <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button onClick={() => supabase.auth.signOut()} className="w-full flex items-center space-x-3 p-3 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors">
            <LogOut size={20} /><span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6 md:p-10 relative">
        <header className="flex justify-between items-center mb-10">
          <div>
            <h2 className={`text-2xl md:text-3xl font-bold ${textHeading} capitalize`}>{currentTab === 'admin' ? 'Admin Control' : currentTab}</h2>
            <p className={`${textMuted} mt-1 hidden md:block`}>Welcome back, {session.user.email}</p>
          </div>
          <div className="flex items-center gap-3">
            {isSubscriptionExpired ? (
              <div className="bg-red-500/10 text-red-500 px-4 py-2 rounded-full text-xs md:text-sm font-semibold border border-red-500/20 flex items-center">
                <AlertTriangle size={14} className="mr-2" /> Subscription Expired
              </div>
            ) : (
              <div className="bg-green-500/10 text-green-500 px-4 py-2 rounded-full text-xs md:text-sm font-semibold border border-green-500/20 flex items-center">
                <span className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></span>System Online
              </div>
            )}
          </div>
        </header>

        {currentTab === 'dashboard' && (
          <>
            {/* GLOBAL STATS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
              <div className={`${bgCard} border ${borderColor} p-6 rounded-2xl shadow-sm`}>
                <p className={`${textMuted} text-sm mb-2`}>Global Monthly Win Rate</p>
                <h3 className="text-3xl font-bold text-green-500 flex items-center gap-2">
                  <TrendingUp size={24} /> {globalStats.winRate.toFixed(1)}%
                </h3>
                <p className={`${textMuted} text-xs mt-1`}>{globalStats.wins} wins / {globalStats.total} trades</p>
              </div>
              <div className={`${bgCard} border ${borderColor} p-6 rounded-2xl shadow-sm`}>
                <p className={`${textMuted} text-sm mb-2`}>Global Monthly Loss Rate</p>
                <h3 className="text-3xl font-bold text-red-500 flex items-center gap-2">
                  <TrendingDown size={24} /> {globalStats.lossRate.toFixed(1)}%
                </h3>
                <p className={`${textMuted} text-xs mt-1`}>{globalStats.losses} losses / {globalStats.total} trades</p>
              </div>

              <div className={`${bgCard} border ${accountMode === 'live' ? 'border-red-500/30' : 'border-blue-500/30'} p-6 rounded-2xl shadow-sm relative overflow-hidden`}>
                <div className="absolute top-0 right-0 p-4 opacity-10"><Wallet size={60} /></div>
                <p className={`${textMuted} text-sm mb-2`}>
                  {accountMode === 'live' ? 'Real Exness Balance' : 'Demo Exness Balance'}
                </p>
                <h3 className={`text-3xl font-bold ${textHeading}`}>
                  {accountBalance > 0 ? `${accountBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })} ${accountCurrency}` : 'Connecting...'}
                </h3>
                {accountMode === 'live' && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-red-500 bg-red-500/10 px-2 py-1 rounded">
                    <AlertTriangle size={12} /> LIVE TRADING
                  </span>
                )}
              </div>

              <div className={`${bgCard} border ${borderColor} p-6 rounded-2xl shadow-sm`}>
                <p className={`${textMuted} text-sm mb-2`}>My Monthly Trades</p>
                <h3 className={`text-3xl font-bold ${textHeading}`}>{myStats.total}</h3>
                <p className={`${textMuted} text-xs mt-1`}>
                  Win: {myStats.winRate.toFixed(1)}% | Loss: {myStats.lossRate.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* SUBSCRIPTION WARNING */}
            {isSubscriptionExpired && (
              <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 flex items-center gap-3">
                <AlertTriangle size={20} />
                <div>
                  <p className="font-bold">Subscription Expired</p>
                  <p className="text-sm">Your trading is paused. Pay $3 USDT via the Telegram bot to renew.</p>
                </div>
              </div>
            )}

            {/* BROKER NOT CONNECTED WARNING */}
            {!brokerConnected && (
              <div className="mb-6 p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-500 flex items-center gap-3">
                <AlertTriangle size={20} />
                <div>
                  <p className="font-bold">Broker Not Connected</p>
                  <p className="text-sm">Go to Settings and connect your Exness MT5 account to see your personal trading activities.</p>
                </div>
              </div>
            )}

            {/* PERSONAL POSITIONS - only if broker connected */}
            {brokerConnected && (
              <div className={`${bgCard} border ${borderColor} rounded-2xl overflow-hidden shadow-sm`}>
                <div className={`p-6 border-b ${borderColor}`}><h3 className={`text-lg font-semibold ${textHeading}`}>My Live Positions</h3></div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-max">
                    <thead><tr className={`${textMuted} text-sm border-b ${borderColor} ${inputBg}`}><th className="p-4 font-medium">Asset</th><th className="p-4 font-medium">Type</th><th className="p-4 font-medium">Entry Price</th><th className="p-4 font-medium">Stop Loss</th><th className="p-4 font-medium">Take Profit</th><th className="p-4 font-medium">Time</th></tr></thead>
                    <tbody>
                      {positions.length === 0 ? (
                        <tr><td colSpan={6} className={`p-8 text-center ${textMuted}`}>No open positions.</td></tr>
                      ) : (
                        positions.map((pos) => (
                          <tr key={pos.id} className={`border-b ${borderColor} ${bgHover} transition-colors`}>
                            <td className={`p-4 font-semibold ${textHeading}`}>{pos.symbol}</td>
                            <td className="p-4">
                              <span className={`px-2 py-1 rounded text-xs font-bold ${pos.direction === 'SHORT' ? 'bg-red-500/10 text-red-500' : 'bg-blue-500/10 text-blue-500'}`}>
                                {pos.direction || 'LONG'}
                              </span>
                            </td>
                            <td className="p-4">{Number(pos.entry_price).toFixed(2)}</td>
                            <td className="p-4 text-red-500">{Number(pos.stop_loss).toFixed(2)}</td>
                            <td className="p-4 text-green-500">{pos.take_profit ? Number(pos.take_profit).toFixed(2) : '-'}</td>
                            <td className={`p-4 text-sm ${textMuted}`}>{new Date(pos.entry_time).toLocaleString()}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {currentTab === 'history' && (
          <>
            {!brokerConnected ? (
              <div className={`${bgCard} border ${borderColor} p-8 rounded-2xl text-center ${textMuted}`}>
                Connect your broker in Settings to view your personal trade history.
              </div>
            ) : (
              <div className={`${bgCard} border ${borderColor} rounded-2xl overflow-hidden shadow-sm`}>
                <div className={`p-6 border-b ${borderColor} flex justify-between items-center`}>
                  <h3 className={`text-lg font-semibold ${textHeading}`}>My Monthly Trade History</h3>
                  <span className={`${textMuted} text-sm`}>Win: {myStats.winRate.toFixed(1)}% | Loss: {myStats.lossRate.toFixed(1)}%</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-max">
                    <thead><tr className={`${textMuted} text-sm border-b ${borderColor} ${inputBg}`}><th className="p-4 font-medium">Asset</th><th className="p-4 font-medium">Type</th><th className="p-4 font-medium">Entry Date</th><th className="p-4 font-medium">Exit Date</th><th className="p-4 font-medium">P&L</th><th className="p-4 font-medium">Result</th></tr></thead>
                    <tbody>
                      {trades.length === 0 ? (
                        <tr><td colSpan={6} className={`p-8 text-center ${textMuted}`}>No closed trades this month.</td></tr>
                      ) : (
                        trades.map((trade) => (
                          <tr key={trade.id} className={`border-b ${borderColor} ${bgHover} transition-colors`}>
                            <td className={`p-4 font-semibold ${textHeading}`}>{trade.symbol}</td>
                            <td className="p-4">
                              <span className={`px-2 py-1 rounded text-xs font-bold ${trade.direction === 'SHORT' ? 'bg-red-500/10 text-red-500' : 'bg-blue-500/10 text-blue-500'}`}>
                                {trade.direction || 'LONG'}
                              </span>
                            </td>
                            <td className={`p-4 text-sm ${textMuted}`}>{new Date(trade.entry_time).toLocaleString()}</td>
                            <td className={`p-4 text-sm ${textMuted}`}>{new Date(trade.exit_time).toLocaleString()}</td>
                            <td className={`p-4 font-bold ${Number(trade.pnl_abs) >= 0 ? 'text-green-500' : 'text-red-500'}`}>${Number(trade.pnl_abs).toFixed(2)}</td>
                            <td className="p-4 text-sm">
                              <span className={`px-2 py-1 rounded text-xs font-bold ${
                                trade.exit_reason === 'TP' ? 'bg-green-500/10 text-green-500' :
                                trade.exit_reason === 'SL' ? 'bg-red-500/10 text-red-500' :
                                'bg-gray-500/10 text-gray-500'
                              }`}>
                                {trade.exit_reason}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {currentTab === 'settings' && (
          <div className={`${bgCard} border ${borderColor} rounded-2xl p-6 md:p-8 max-w-2xl shadow-sm`}>
            <div className="flex items-center gap-3 mb-6"><ShieldCheck className="text-blue-500" size={28} /><h3 className={`text-xl font-bold ${textHeading}`}>Broker Connection</h3></div>
            <p className={`${textMuted} mb-6`}>Enter your Exness MT5 details below. Ensure you select the correct account type.</p>

            {isSubscriptionExpired && (
              <div className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
                Subscription expired. Connect via Telegram bot to renew before trading.
              </div>
            )}

            <form onSubmit={saveSettings} className="space-y-5">

              <div className={`p-4 rounded-xl border ${borderColor} ${inputBg}`}>
                <label className={`block text-sm font-medium mb-3 ${textMain}`}>Account Type</label>
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="accountMode" value="demo" checked={accountMode === 'demo'} onChange={() => {
                      setAccountMode('demo');
                      if (exnessServer.startsWith('Exness-MT5Real')) setExnessServer('Exness-MT5Trial9');
                    }} className="w-4 h-4 text-blue-600 focus:ring-blue-500" />
                    <span className={textMain}>Demo (Trial)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="accountMode" value="live" checked={accountMode === 'live'} onChange={() => {
                      setAccountMode('live');
                      if (exnessServer.startsWith('Exness-MT5Trial')) setExnessServer('Exness-MT5Real8');
                    }} className="w-4 h-4 text-red-600 focus:ring-red-500" />
                    <span className={textMain}>Real (Live)</span>
                  </label>
                </div>
                {accountMode === 'live' && (
                  <div className="mt-3 flex items-start gap-2 text-xs text-red-500 bg-red-500/10 p-3 rounded-lg">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                    <p>Warning: You are connecting a live account. The bot will execute real trades with real money.</p>
                  </div>
                )}
              </div>

              <div>
                <label className={`block text-sm font-medium mb-2 ${textMain}`}>MT5 Account Number</label>
                <input type="text" value={exnessAccount} onChange={e => setExnessAccount(e.target.value)} placeholder="e.g. 477711881" className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg ${textMain} focus:outline-none focus:border-blue-500`} required />
              </div>

              <div>
                <label className={`block text-sm font-medium mb-2 ${textMain}`}>MT5 Password</label>
                <input type="password" value={exnessPassword} onChange={e => setExnessPassword(e.target.value)} placeholder="••••••••" className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg ${textMain} focus:outline-none focus:border-blue-500`} required />
              </div>

              <div>
                <label className={`block text-sm font-medium mb-2 ${textMain}`}>Server Name</label>
                <input type="text" value={exnessServer} onChange={e => setExnessServer(e.target.value)} placeholder={accountMode === 'live' ? "Exness-MT5Real8" : "Exness-MT5Trial9"} className={`w-full ${inputBg} border ${borderColor} p-3 rounded-lg ${textMain} focus:outline-none focus:border-blue-500`} required />
              </div>

              <button type="submit" disabled={isSaving} className={`flex items-center justify-center gap-2 w-full md:w-auto px-6 text-white font-semibold py-3 rounded-lg transition-colors disabled:opacity-50 ${accountMode === 'live' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {isSaving ? 'Saving...' : <><Save size={18} /> Save Credentials</>}
              </button>
            </form>
          </div>
        )}

        {currentTab === 'admin' && isAdmin && (
          <div className={`${bgCard} border ${borderColor} rounded-2xl overflow-hidden shadow-sm`}>
            <div className={`p-6 border-b ${borderColor} flex justify-between items-center`}>
              <div><h3 className={`text-lg font-semibold ${textHeading}`}>User Management</h3><p className={`text-sm ${textMuted}`}>Total Users: {allUsers.length}</p></div>
              <Users className="text-blue-500" size={24} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-max">
                <thead><tr className={`${textMuted} text-sm border-b ${borderColor} ${inputBg}`}><th className="p-4 font-medium">User ID</th><th className="p-4 font-medium">Email</th><th className="p-4 font-medium">Exness Account</th><th className="p-4 font-medium">Mode</th><th className="p-4 font-medium">Balance</th><th className="p-4 font-medium">Subscription</th><th className="p-4 font-medium">Status</th></tr></thead>
                <tbody>
                  {allUsers.map((user) => {
                    const expired = user.subscription_expires_at && new Date(user.subscription_expires_at) < new Date();
                    return (
                      <tr key={user.user_id} className={`border-b ${borderColor} ${bgHover} transition-colors`}>
                        <td className={`p-4 font-mono text-xs ${textMuted}`}>{user.user_id.split('-')[0]}...</td>
                        <td className={`p-4 text-sm ${textHeading}`}>{user.email || '-'}</td>
                        <td className={`p-4 font-semibold ${textHeading}`}>{user.exness_account || 'Not Connected'}</td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${user.account_mode === 'live' ? 'bg-red-500/10 text-red-500' : 'bg-blue-500/10 text-blue-500'}`}>
                            {user.account_mode?.toUpperCase() || 'DEMO'}
                          </span>
                        </td>
                        <td className={`p-4 ${Number(user.account_balance) > 0 ? 'text-green-500' : textMuted}`}>{user.account_balance ? `${user.account_balance} ${user.account_currency}` : '-'}</td>
                        <td className="p-4">
                          {expired ? (
                            <span className="bg-red-500/10 text-red-500 px-2 py-1 rounded text-xs font-bold">Expired</span>
                          ) : (
                            <span className="bg-green-500/10 text-green-500 px-2 py-1 rounded text-xs font-bold">Active</span>
                          )}
                        </td>
                        <td className="p-4">
                          {user.exness_account ? (
                            <span className="bg-green-500/10 text-green-500 px-2 py-1 rounded text-xs font-bold">Connected</span>
                          ) : (
                            <span className="bg-yellow-500/10 text-yellow-500 px-2 py-1 rounded text-xs font-bold">Pending</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
