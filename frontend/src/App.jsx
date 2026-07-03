import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react'; // Phase 1: QR Code Import

// Dynamically set the backend URL (Vercel will use the environment variable, local will use localhost)
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

// Connect to the real-time socket server
const socket = io(BACKEND_URL);

function App() {
  // App State
  const [urls, setUrls] = useState([]);
  const [longUrl, setLongUrl] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [expiresAt, setExpiresAt] = useState(''); // Phase 2: Expiration State
  const [error, setError] = useState('');
  
  // Auth State
  const [usernameInput, setUsernameInput] = useState(''); 
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [isLogin, setIsLogin] = useState(true);

  // Extract user details securely from the token
  const userDetails = token ? JSON.parse(atob(token.split('.')[1])) : null;
  const currentUserId = userDetails?.userId || null;
  const currentUsername = userDetails?.username || 'User';

  const fetchUrls = () => {
    fetch(`${BACKEND_URL}/api/urls?userId=${currentUserId || ''}`)
      .then(res => res.json())
      .then(data => setUrls(data))
      .catch(err => console.error(err));
  };

  useEffect(() => {
    fetchUrls();
    // Listen for real-time updates from other users clicking links
    socket.on('url_updated', () => fetchUrls());
    return () => socket.off('url_updated');
  }, [token]);

  const handleAuth = async (e) => {
    e.preventDefault();
    const endpoint = isLogin ? '/api/login' : '/api/register';
    const bodyData = isLogin ? { email, password } : { username: usernameInput, email, password };

    const res = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyData)
    });
    
    const data = await res.json();
    if (res.ok) {
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setError('');
    } else {
      setError(data.error);
    }
  };

  // Fixed handleLogout function!
  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUrls([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await fetch(`${BACKEND_URL}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Send all new fields to the backend
      body: JSON.stringify({ longUrl, customAlias, token, expiresAt }) 
    });
    
    const data = await res.json(); 

    if (res.ok) {
      setLongUrl('');
      setCustomAlias('');
      setExpiresAt('');
      setError('');
      fetchUrls(); // Refresh the list instantly
    } else {
      // Phase 3: Display exact backend errors (like Rate Limit warnings)
      setError(data.error || "Failed to shorten or alias taken.");
    }
  };

  // ==========================================
  //            UNAUTHENTICATED UI
  // ==========================================
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-purple-50 p-6">
        <form onSubmit={handleAuth} className="bg-white/80 backdrop-blur-xl p-10 rounded-3xl shadow-2xl w-full max-w-md border border-gray-100 transition-all">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600 mb-2">
              ✂️ LinkSnap
            </h1>
            <h2 className="text-gray-500 font-medium">{isLogin ? 'Welcome back!' : 'Create your account'}</h2>
          </div>

          {!isLogin && (
            <input 
              className="w-full p-4 mb-4 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all" 
              placeholder="Display Name" 
              onChange={(e) => setUsernameInput(e.target.value)} 
              required={!isLogin}
            />
          )}

          <input className="w-full p-4 mb-4 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all" type="email" placeholder="Email Address" onChange={(e) => setEmail(e.target.value)} required />
          <input className="w-full p-4 mb-6 bg-gray-50/50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all" type="password" placeholder="Password" onChange={(e) => setPassword(e.target.value)} required />
          
          <button className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white p-4 rounded-xl font-bold text-lg hover:shadow-lg transform hover:-translate-y-0.5 transition-all">
            {isLogin ? 'Sign In' : 'Sign Up'}
          </button>
          
          <p className="mt-6 text-center text-sm font-medium text-gray-500">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <span className="text-blue-600 cursor-pointer hover:underline" onClick={() => setIsLogin(!isLogin)}>
              {isLogin ? 'Create one' : 'Log in here'}
            </span>
          </p>
          
          {error && <p className="bg-red-50 text-red-500 mt-6 p-3 rounded-lg text-center text-sm border border-red-100">{error}</p>}
        </form>
      </div>
    );
  }

  // ==========================================
  //             AUTHENTICATED UI
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-12 font-sans text-slate-800">
      <div className="max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-center mb-12 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600 mb-4 md:mb-0 tracking-tight">
            ✂️ LinkSnap
          </h1>
          <div className="flex items-center gap-6">
            <p className="text-slate-500 font-medium">
              Hey, <span className="text-slate-800 font-bold">{currentUsername}</span> 👋
            </p>
            <button onClick={handleLogout} className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 px-5 py-2.5 rounded-xl font-bold transition-colors">
              Logout
            </button>
          </div>
        </div>
        
        {/* Creator Form with Expiration Date Picker */}
        <form onSubmit={handleSubmit} className="bg-white p-6 md:p-8 rounded-3xl shadow-md border border-slate-100 mb-12 flex flex-col gap-4">
          <div className="flex flex-col md:flex-row gap-4">
            <input 
              className="flex-1 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none transition-all text-lg" 
              placeholder="Paste your long URL here..." 
              value={longUrl} 
              onChange={(e) => setLongUrl(e.target.value)} 
              required
            />
          </div>
          
          <div className="flex flex-col md:flex-row gap-4 items-center">
            <input 
              className="w-full md:flex-1 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none transition-all text-lg" 
              placeholder="Custom Alias (optional)" 
              value={customAlias} 
              onChange={(e) => setCustomAlias(e.target.value)} 
            />
            
            <div className="w-full md:w-auto flex flex-col flex-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 px-1">Optional Expiration</label>
              <input 
                type="datetime-local"
                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none transition-all text-lg text-slate-500" 
                value={expiresAt} 
                onChange={(e) => setExpiresAt(e.target.value)} 
              />
            </div>

            <button className="w-full md:w-auto bg-slate-900 text-white px-8 py-4 h-[62px] self-end rounded-xl font-bold text-lg hover:bg-slate-800 hover:shadow-lg transition-all whitespace-nowrap">
              Shorten It
            </button>
          </div>
        </form>

        {error && <p className="bg-red-50 text-red-500 -mt-8 mb-8 p-4 rounded-xl text-center font-medium border border-red-100 max-w-lg mx-auto">{error}</p>}

        {/* Links Grid */}
        <div className="grid gap-6">
          {urls.length === 0 ? (
            <div className="text-center p-12 bg-white rounded-3xl border border-slate-100 shadow-sm text-slate-400">
              <p className="text-xl font-medium">You haven't shortened any links yet.</p>
              <p className="mt-2 text-sm">Paste a URL above to get started!</p>
            </div>
          ) : (
            urls.map(url => {
              // Phase 4: Analytics Math
              const total = url.analytics?.length || 0;
              const mobileClicks = url.analytics?.filter(a => a.device === 'Mobile').length || 0;
              const desktopClicks = total - mobileClicks;
              const browsers = url.analytics?.map(a => a.browser) || [];
              const uniqueBrowsers = [...new Set(browsers)].slice(0, 3).join(', ') || 'None yet';

              return (
                <div key={url._id} className="bg-white p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md border border-slate-100 flex flex-col gap-6 transition-all group">
                  
                  {/* Top Row: Info, QR, Clicks */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex-1 overflow-hidden w-full">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Destination</p>
                      <p className="text-slate-600 truncate mb-4">{url.longUrl}</p>
                      
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Short Link</p>
                      <a className="text-blue-600 font-semibold text-lg hover:text-purple-600 transition-colors inline-block" href={url.shortUrl} target="_blank" rel="noreferrer">
                        {url.shortUrl}
                      </a>
                    </div>
                    
                    <div className="flex items-center gap-4 self-stretch md:self-auto justify-between">
                      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm transition-transform hover:scale-105">
                        <QRCodeSVG 
                          value={url.shortUrl} 
                          size={80} 
                          bgColor={"#ffffff"}
                          fgColor={"#0f172a"} 
                          level={"L"} 
                        />
                      </div>
                      
                      <div className="flex flex-col items-center justify-center bg-slate-50 group-hover:bg-blue-50 px-8 py-6 rounded-2xl min-w-[140px] border border-slate-100 transition-colors">
                        <p className="text-4xl font-black text-slate-800 group-hover:text-blue-600 transition-colors">{url.clicks}</p>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-2">Clicks</p>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Analytics Drawer */}
                  <div className="border-t border-slate-100 pt-4 mt-2 grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/50 p-4 rounded-2xl text-sm">
                    <div>
                      <span className="font-bold text-slate-400 uppercase text-xs tracking-wider block mb-1">Devices</span>
                      <p className="text-slate-700 font-medium">
                        🖥️ Desktop: <span className="font-bold text-slate-900">{desktopClicks}</span> | 📱 Mobile: <span className="font-bold text-slate-900">{mobileClicks}</span>
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-slate-400 uppercase text-xs tracking-wider block mb-1">Top Browsers</span>
                      <p className="text-slate-700 font-medium truncate" title={uniqueBrowsers}>
                        🌐 {uniqueBrowsers}
                      </p>
                    </div>
                    <div>
                      <span className="font-bold text-slate-400 uppercase text-xs tracking-wider block mb-1">Latest Visitor IP</span>
                      <p className="text-slate-500 font-mono text-xs mt-1">
                        📍 {url.analytics?.[url.analytics.length - 1]?.ip || 'No data yet'}
                      </p>
                    </div>
                  </div>

                </div>
              );
            })
          )}
        </div>

      </div>
    </div>
  );
}

export default App;