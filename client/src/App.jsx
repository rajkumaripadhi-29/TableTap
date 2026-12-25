import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { api } from "./apiExport.js";
import { TOKEN_KEY, USER_KEY, UNAUTHORIZED_EVENT } from "./api.js";
import heroImg from "./assets/hero-tabletap.jpg";
import {
  ClipboardList,
  Utensils,
  LogOut,
  Plus,
  Trash2,
  Pencil,
  QrCode,
  RefreshCw,
  CheckCircle,
  Clock,
  CreditCard,
  ShoppingCart,
  ArrowRight,
  Printer,
  Flame
} from "lucide-react";

const ORDER_PHASES = ["Placed", "Preparing", "Ready", "Delivered"];

const CHICKEN_PIECES = [
  { id: "drumstick", label: "Crispy Drumstick", emoji: "🍗", tag: "Hot & Crunchy" },
  { id: "wings", label: "Peri-Peri Wings", emoji: "🔥", tag: "Spicy Glaze" },
  { id: "tikka", label: "Tandoori Chicken", emoji: "🍗", tag: "Smoky Grill" },
  { id: "popcorn", label: "Golden Bites", emoji: "✨", tag: "Chef Special" }
];

function money(n) {
  return `₹${Number(n || 0).toFixed(2)}`;
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatPaymentLabel(order) {
  if (order.paymentStatus === "Paid") {
    return order.paymentMethod ? `Paid by ${order.paymentMethod}` : "Paid";
  }
  return "Unpaid";
}

function useAuth() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  });

  const login = useCallback((data) => {
    sessionStorage.setItem(TOKEN_KEY, data.token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  return { user, login, logout };
}

function Shell({ children, user, logout }) {
  return <div className="app-shell">
    <header className="topbar">
      <Link to="/" className="brand"><span className="brand-mark"><Utensils size={19}/></span>TableTap</Link>
      <div className="top-actions">
        {user && <><span className="user-chip">{user.name} · {user.role}</span><button className="btn btn-ghost btn-small" onClick={logout}><LogOut size={15}/> Logout</button></>}
      </div>
    </header>
    <main className="main">{children}</main>
    <footer className="footer">TableTap · QR ordering and restaurant operations</footer>
  </div>;
}

function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("admin@tabletap.com");
  const [password, setPassword] = useState("Admin123!");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (mode !== "success") return;
    const timer = setTimeout(() => {
      setMode("login");
      setInfo("Password reset successful. Sign in with your new password.");
    }, 2800);
    return () => clearTimeout(timer);
  }, [mode]);

  function switchMode(next, keepInfo = false) {
    setMode(next);
    setError("");
    if (!keepInfo) setInfo("");
    if (next === "login") {
      setOtp("");
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
    }
    if (next === "forgot") {
      setOtp("");
      setResetToken("");
    }
  }

  async function submit(e) {
    e.preventDefault(); setError(""); setInfo(""); setBusy(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      onLogin(data);
      navigate(data.user.role === "admin" ? "/admin" : "/staff");
    } catch (err) { setError(err.response?.data?.message || "Could not log in. Check the API connection."); }
    finally { setBusy(false); }
  }

  async function requestOtp(e) {
    if (e) e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your registered email address.");
      return;
    }
    setError(""); setInfo(""); setBusy(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setOtp("");
      setResetToken("");
      setCooldown(60);
      setInfo(data.message);
      setMode("verify");
    } catch (err) { setError(err.response?.data?.message || "Could not send verification OTP."); }
    finally { setBusy(false); }
  }

  async function verifyOtp(e) {
    e.preventDefault(); setError(""); setInfo("");
    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError("Please enter the 6-digit numeric OTP.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/auth/verify-otp", { email, otp: cleanedOtp });
      setResetToken(data.resetToken);
      setOtp("");
      setInfo(data.message || "OTP verified. Please set your new password.");
      setMode("reset");
    } catch (err) { setError(err.response?.data?.message || "Could not verify OTP."); }
    finally { setBusy(false); }
  }

  async function submitReset(e) {
    e.preventDefault(); setError(""); setInfo("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/auth/reset-password", { email, resetToken, newPassword, confirmPassword });
      setPassword("");
      setOtp("");
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
      setInfo(data.message || "Password reset successful.");
      setMode("success");
    } catch (err) { setError(err.response?.data?.message || "Could not reset password."); }
    finally { setBusy(false); }
  }

  if (mode === "forgot") {
    return <div className="auth-wrap"><form className="panel auth-card" onSubmit={requestOtp}>
      <div className="eyebrow">ACCOUNT RECOVERY</div>
      <h1>Forgot password</h1>
      <p className="muted">Enter your registered email address (Admin, Kitchen, Waiter, or Cashier) to receive a 6-digit verification OTP.</p>
      {error && <div className="alert">{error}</div>}
      {info && <div className="notice">{info}</div>}
      <label>Registered email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" required/></label>
      <button className="btn btn-primary full" disabled={busy}>{busy ? "Sending OTP…" : "Send OTP"}</button>
      <div className="auth-links">
        <button type="button" className="link-btn" onClick={()=>switchMode("login")}>Return to Login</button>
      </div>
    </form></div>;
  }

  if (mode === "verify") {
    return <div className="auth-wrap"><form className="panel auth-card" onSubmit={verifyOtp}>
      <div className="eyebrow">EMAIL VERIFICATION</div>
      <h1>Verify OTP</h1>
      <p className="muted">Enter the 6-digit code sent to <strong>{email}</strong>. It expires in 10 minutes.</p>
      {error && <div className="alert">{error}</div>}
      {info && <div className="notice">{info}</div>}
      <label>6-digit OTP
        <input
          className="otp-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          onChange={e=>setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="000000"
          required
        />
      </label>
      <button className="btn btn-primary full" disabled={busy || otp.length !== 6}>{busy ? "Verifying…" : "Verify OTP"}</button>
      <div className="auth-links">
        <button
          type="button"
          className="link-btn"
          disabled={busy || cooldown > 0}
          onClick={()=>requestOtp()}
        >
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
        </button>
        <button type="button" className="link-btn" onClick={()=>switchMode("forgot")}>Change email</button>
        <button type="button" className="link-btn" onClick={()=>switchMode("login")}>Return to Login</button>
      </div>
    </form></div>;
  }

  if (mode === "reset") {
    return <div className="auth-wrap"><form className="panel auth-card" onSubmit={submitReset}>
      <div className="eyebrow">SET NEW PASSWORD</div>
      <h1>Reset password</h1>
      <p className="muted">Choose a strong new password for <strong>{email}</strong>.</p>
      {error && <div className="alert">{error}</div>}
      {info && <div className="notice">{info}</div>}
      <label>New password<input type="password" minLength={8} value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Minimum 8 characters" required/></label>
      <label>Confirm password<input type="password" minLength={8} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Re-enter new password" required/></label>
      <button className="btn btn-primary full" disabled={busy}>{busy ? "Resetting password…" : "Reset password"}</button>
      <div className="auth-links">
        <button type="button" className="link-btn" onClick={()=>switchMode("login")}>Return to Login</button>
      </div>
    </form></div>;
  }

  if (mode === "success") {
    return <div className="auth-wrap"><div className="panel auth-card auth-success">
      <div className="auth-success-icon"><CheckCircle size={34}/></div>
      <div className="eyebrow">ALL SET</div>
      <h1>Password reset successful</h1>
      <p className="muted">{info || "Your password has been updated. Redirecting to login…"}</p>
      <button type="button" className="btn btn-primary full" onClick={()=>switchMode("login", true)}>Return to Login</button>
    </div></div>;
  }

  return <div className="auth-wrap"><form className="panel auth-card" onSubmit={submit}>
    <div className="eyebrow">STAFF ACCESS</div><h1>Welcome back</h1><p className="muted">Sign in to manage restaurant orders.</p>
    {error && <div className="alert">{error}</div>}
    {info && <div className="notice">{info}</div>}
    <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
    <button className="btn btn-primary full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    <div className="auth-links">
      <button type="button" className="link-btn" onClick={()=>switchMode("forgot")}>Forgot Password?</button>
    </div>
    <div className="hint">Demo admin: admin@tabletap.com / Admin123!</div>
  </form></div>;
}

function Home() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);

  useEffect(() => {
    if (!autoCycle) return;
    const timer = setInterval(() => {
      setActiveIndex(prev => (prev + 1) % CHICKEN_PIECES.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [autoCycle]);

  const activePiece = CHICKEN_PIECES[activeIndex];

  function togglePiece(idx) {
    setAutoCycle(false);
    setActiveIndex(idx);
  }

  return <div className="hero">
    <div className="hero-copy">
      <div className="eyebrow">SMARTER DINE-IN SERVICE</div>
      <h1>Good food.<br/><em>Less waiting.</em></h1>
      <p>TableTap connects guests, kitchen staff, waiters and cashiers through simple table QR codes and one shared order flow.</p>
      <div className="hero-actions">
        <Link className="btn btn-primary" to="/login">Staff / Admin Login</Link>
        <Link className="btn btn-light" to="/table/01">Try customer demo <ArrowRight size={16}/></Link>
      </div>

      <div className="chicken-showcase" aria-label="Fresh chicken specials toggle">
        <div className="chicken-showcase-head">
          <span className="chicken-live-badge"><Flame size={13}/> Fresh from the grill</span>
          <button type="button" className="chicken-auto-btn" onClick={() => setAutoCycle(v => !v)}>
            {autoCycle ? "Pause toggle" : "Auto toggle"}
          </button>
        </div>
        <div className="chicken-toggle-row">
          {CHICKEN_PIECES.map((piece, idx) => {
            const isActive = idx === activeIndex;
            return <button
              key={piece.id}
              type="button"
              className={`chicken-chip ${isActive ? "active" : ""}`}
              onClick={() => togglePiece(idx)}
              aria-pressed={isActive}
            >
              <span className="chicken-emoji" aria-hidden="true">{piece.emoji}</span>
              <span className="chicken-chip-label">{piece.label}</span>
            </button>;
          })}
        </div>
        <div className="chicken-spotlight" key={activePiece.id}>
          <span className="spotlight-emoji" aria-hidden="true">{activePiece.emoji}</span>
          <div>
            <strong>{activePiece.label}</strong>
            <small>{activePiece.tag} · Tap any piece to toggle</small>
          </div>
          <span className="spotlight-pill">Hot</span>
        </div>
      </div>
    </div>

    <div className="hero-media-wrap">
      <div className="floating-chicken floating-chicken-top" aria-hidden="true" onClick={() => togglePiece((activeIndex + 1) % CHICKEN_PIECES.length)} title="Toggle chicken piece">
        <span>🍗</span>
      </div>
      <div className="hero-media">
        <img src={heroImg} alt="Guest scanning a TableTap QR code at Table 5 while the chef cooks in the kitchen" />
      </div>
      <div className="floating-chicken floating-chicken-bottom" aria-hidden="true" onClick={() => togglePiece((activeIndex + 2) % CHICKEN_PIECES.length)} title="Toggle chicken piece">
        <span>🍗</span>
      </div>
    </div>
  </div>;
}

function Protected({ user, roles, children }) {
  if (!user) return <Navigate to="/login" replace/>;
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === "admin" ? "/admin" : "/staff"} replace/>;
  return children;
}

function Admin({ user }) {
  const [tab, setTab] = useState("overview");
  const [menu, setMenu] = useState([]);
  const [tables, setTables] = useState([]);
  const [staff, setStaff] = useState([]);
  const [orders, setOrders] = useState([]);
  const [message, setMessage] = useState("");
  const [itemForm, setItemForm] = useState({ name:"", description:"", price:"", category:"Main Course", image:"", available:true });
  const [editing, setEditing] = useState(null);
  const [tableNumber, setTableNumber] = useState("");
  const [staffForm, setStaffForm] = useState({ name:"", email:"", password:"", role:"kitchen" });
  const [editingStaff, setEditingStaff] = useState(null);
  const [qr, setQr] = useState({});
  const [loading, setLoading] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const loadInFlightRef = useRef(false);
  const ordersPollInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!silent) setLoading(true);
    try {
      const [m,t,s,o] = await Promise.all([api.get("/menu/all"), api.get("/tables"), api.get("/auth/staff"), api.get("/orders")]);
      if (!mountedRef.current) return;
      setMenu(m.data); setTables(t.data); setStaff(s.data); setOrders(o.data);
    } catch (e) {
      if (!mountedRef.current) return;
      if (e.response?.status !== 401) {
        setMessage(e.response?.data?.message || "Could not load admin data.");
      }
    } finally {
      loadInFlightRef.current = false;
      if (mountedRef.current && !silent) setLoading(false);
    }
  }, []);

  const pollOrders = useCallback(async () => {
    if (ordersPollInFlightRef.current || loadInFlightRef.current) return;
    ordersPollInFlightRef.current = true;
    try {
      const { data } = await api.get("/orders");
      if (!mountedRef.current) return;
      setOrders(data);
    } catch (e) {
      if (!mountedRef.current) return;
      if (e.response?.status === 403) {
        setMessage(e.response?.data?.message || "You do not have permission to view orders.");
      }
    } finally {
      ordersPollInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(pollOrders, 4000);
    return () => clearInterval(timer);
  }, [load, pollOrders]);

  async function saveItem(e) {
    e.preventDefault(); setMessage("");
    try {
      if (editing) await api.put(`/menu/${editing}`, itemForm);
      else await api.post("/menu", itemForm);
      setItemForm({ name:"", description:"", price:"", category:"Main Course", image:"", available:true }); setEditing(null); setMessage("Menu item saved."); load();
    } catch(e) { setMessage(e.response?.data?.message || "Could not save item."); }
  }
  async function deleteItem(id) {
    if (!confirm("Delete this menu item?")) return;
    try {
      await api.delete(`/menu/${id}`);
      setMessage("Menu item deleted.");
      load();
    } catch (e) { setMessage(e.response?.data?.message || "Could not delete menu item."); }
  }

  async function addTable(e) {
    e.preventDefault(); setMessage("");
    try {
      await api.post("/tables", { tableNumber });
      setTableNumber("");
      setMessage("Table added.");
      load();
    } catch(e) { setMessage(e.response?.data?.message || "Could not add table."); }
  }
  async function deleteTable(table) {
    if (!confirm(`Delete Table ${table.tableNumber}?`)) return;
    setMessage("");
    try {
      await api.delete(`/tables/${table._id}`);
      setQr(old => {
        const next = { ...old };
        delete next[table._id];
        return next;
      });
      setMessage(`Table ${table.tableNumber} deleted.`);
      load();
    } catch (e) { setMessage(e.response?.data?.message || "Could not delete table."); }
  }

  function startEditStaff(member) {
    setEditingStaff(member._id);
    setStaffForm({ name: member.name, email: member.email, password: "", role: member.role });
  }
  function cancelEditStaff() {
    setEditingStaff(null);
    setStaffForm({ name:"", email:"", password:"", role:"kitchen" });
  }
  async function saveStaff(e) {
    e.preventDefault(); setMessage("");
    try {
      if (editingStaff) {
        const payload = { name: staffForm.name, email: staffForm.email, role: staffForm.role };
        if (staffForm.password) payload.password = staffForm.password;
        await api.put(`/auth/staff/${editingStaff}`, payload);
        setMessage("Staff account updated.");
      } else {
        await api.post("/auth/staff", staffForm);
        setMessage("Staff account created.");
      }
      cancelEditStaff();
      load();
    } catch(e) { setMessage(e.response?.data?.message || "Could not save staff account."); }
  }
  async function deleteStaff(member) {
    if (!confirm(`Delete staff account "${member.name}"?`)) return;
    setMessage("");
    try {
      await api.delete(`/auth/staff/${member._id}`);
      if (editingStaff === member._id) cancelEditStaff();
      setMessage(`Staff account "${member.name}" deleted.`);
      load();
    } catch (e) { setMessage(e.response?.data?.message || "Could not delete staff account."); }
  }

  async function deleteAllHistory() {
    if (!confirm("Delete ALL paid order history? This frees MongoDB storage and cannot be undone.")) return;
    setDeletingHistory(true); setMessage("");
    try {
      const { data } = await api.delete("/orders/history");
      setMessage(data.message || "Paid order history deleted.");
      await load();
    } catch (e) {
      setMessage(e.response?.data?.message || "Could not delete paid order history.");
    } finally {
      setDeletingHistory(false);
    }
  }

  async function makeQR(table) {
    const url = `${window.location.origin}/table/${encodeURIComponent(table.tableNumber)}`;
    const data = await QRCode.toDataURL(url, { width: 260, margin: 2 });
    setQr(old => ({...old, [table._id]: data}));
  }

  async function changeAdminPassword(e) {
    e.preventDefault();
    setPwError("");
    setMessage("");
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }
    setPwBusy(true);
    try {
      const { data } = await api.post("/auth/admin/change-password", {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      });
      setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setMessage(data.message || "Admin password changed successfully.");
    } catch (err) {
      setPwError(err.response?.data?.message || "Could not change password.");
    } finally {
      setPwBusy(false);
    }
  }

  const activeOrders = orders.filter(o => o.paymentStatus !== "Paid");
  const completedOrders = orders
    .filter(o => o.paymentStatus === "Paid")
    .slice()
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

  return <div className="dashboard">
    <div className="page-heading">
      <div><div className="eyebrow">CONTROL CENTRE</div><h1>Admin dashboard</h1><p className="muted">Manage your menu, tables, staff and restaurant activity.</p></div>
      <button className="btn btn-light" onClick={() => load()} disabled={loading}><RefreshCw size={16}/> Refresh</button>
    </div>
    {message && <div className="notice">{message}<button onClick={()=>setMessage("")}>×</button></div>}
    <div className="tabs">
      {[["overview","Overview"],["menu","Menu"],["tables","Tables & QR"],["staff","Staff"],["security","Security"]].map(([id,label])=><button key={id} className={tab===id?"tab active":"tab"} onClick={()=>setTab(id)}>{label}</button>)}
    </div>

    {tab==="overview" && <>
      <div className="stats-grid">
        <Stat label="Total orders" value={orders.length} icon={<ClipboardList/>}/>
        <Stat label="Active orders" value={activeOrders.length} icon={<Clock/>}/>
        <Stat label="Completed (Paid)" value={completedOrders.length} icon={<CheckCircle/>}/>
        <Stat label="Paid revenue" value={money(completedOrders.reduce((s,o)=>s+o.totalAmount,0))} icon={<CreditCard/>}/>
      </div>

      <div className="overview-two-col">
        <section className="panel overview-col">
          <div className="section-head">
            <h2>Order Active</h2>
            <span className="count">{activeOrders.length}</span>
          </div>
          <p className="muted col-sub">Unpaid orders grouped by phase.</p>
          <div className="phase-groups">
            {ORDER_PHASES.map(phase => {
              const phaseOrders = activeOrders.filter(o => o.orderStatus === phase);
              return <div className="phase-group" key={phase}>
                <div className="phase-head">
                  <span className={`status status-${phase.toLowerCase()}`}>{phase}</span>
                  <span className="phase-count">{phaseOrders.length}</span>
                </div>
                {phaseOrders.length === 0 ? (
                  <p className="phase-empty">No orders in {phase.toLowerCase()} phase.</p>
                ) : (
                  <div className="mini-order-list">
                    {phaseOrders.map(o => <div className="mini-order-card" key={o._id}>
                      <div className="mini-order-top">
                        <strong>{o.orderNumber}</strong>
                        <span className="pill">Table #{o.tableNumber}</span>
                      </div>
                      <div className="mini-order-items">{o.items.map(i => `${i.quantity}× ${i.name}`).join(", ")}</div>
                      <div className="mini-order-foot">
                        <span className="muted">{formatTime(o.createdAt)}</span>
                        <span className="mini-order-right">
                          <span className="payment-tag payment-unpaid">Unpaid</span>
                          <strong>{money(o.totalAmount)}</strong>
                        </span>
                      </div>
                    </div>)}
                  </div>
                )}
              </div>;
            })}
          </div>
        </section>

        <section className="panel overview-col">
          <div className="section-head">
            <div className="head-with-count">
              <h2>Order Completed</h2>
              <span className="count">{completedOrders.length}</span>
            </div>
            {user?.role === "admin" && (
              <button
                className="btn btn-danger btn-small"
                onClick={deleteAllHistory}
                disabled={deletingHistory || completedOrders.length === 0}
                title="Delete all paid order history to free MongoDB storage"
              >
                <Trash2 size={14}/> {deletingHistory ? "Deleting…" : "Delete All"}
              </button>
            )}
          </div>
          <p className="muted col-sub">Paid order history with payment method.</p>
          {completedOrders.length === 0 ? (
            <p className="empty">No paid orders in history.</p>
          ) : (
            <div className="mini-order-list">
              {completedOrders.map(o => <div className="mini-order-card completed" key={o._id}>
                <div className="mini-order-top">
                  <strong>{o.orderNumber}</strong>
                  <span className="pill">Table #{o.tableNumber}</span>
                </div>
                <div className="mini-order-items">{o.items.map(i => `${i.quantity}× ${i.name}`).join(", ")}</div>
                <div className="mini-order-foot">
                  <span className="muted">{new Date(o.createdAt).toLocaleString([], { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" })}</span>
                  <span className="mini-order-right">
                    <span className="payment-tag payment-paid">{formatPaymentLabel(o)}</span>
                    <strong>{money(o.totalAmount)}</strong>
                  </span>
                </div>
              </div>)}
            </div>
          )}
        </section>
      </div>
    </>}

    {tab==="menu" && <div className="two-col">
      <section className="panel">
        <h2>{editing?"Edit menu item":"Add menu item"}</h2>
        <form className="form-grid" onSubmit={saveItem}>
          <label>Item name<input value={itemForm.name} onChange={e=>setItemForm({...itemForm,name:e.target.value})} required/></label>
          <label>Price (₹)<input type="number" min="0" step="0.01" value={itemForm.price} onChange={e=>setItemForm({...itemForm,price:e.target.value})} required/></label>
          <label>Category<input value={itemForm.category} onChange={e=>setItemForm({...itemForm,category:e.target.value})}/></label>
          <label>Image URL (optional)<input value={itemForm.image} onChange={e=>setItemForm({...itemForm,image:e.target.value})}/></label>
          <label className="span-2">Description<textarea value={itemForm.description} onChange={e=>setItemForm({...itemForm,description:e.target.value})}/></label>
          <button className="btn btn-primary">{editing?"Update item":"Add item"} <Plus size={15}/></button>
          {editing && <button type="button" className="btn btn-light" onClick={()=>{setEditing(null);setItemForm({name:"",description:"",price:"",category:"Main Course",image:"",available:true});}}>Cancel</button>}
        </form>
      </section>
      <section className="panel">
        <h2>Menu items <span className="count">{menu.length}</span></h2>
        <div className="item-list">
          {menu.map(item=><div className="list-row" key={item._id}>
            <div className="food-thumb">{item.image?<img src={item.image} alt=""/>:<Utensils/>}</div>
            <div className="grow"><strong>{item.name}</strong><small>{item.category} · {money(item.price)}</small></div>
            <button className="icon-btn" title="Edit" onClick={()=>{setEditing(item._id);setItemForm({...item,price:String(item.price)});}}><Pencil size={16}/></button>
            <button className="icon-btn danger" title="Delete" onClick={()=>deleteItem(item._id)}><Trash2 size={16}/></button>
          </div>)}
        </div>
      </section>
    </div>}

    {tab==="tables" && <>
      <section className="panel">
        <h2>Add restaurant table</h2>
        <form className="inline-form" onSubmit={addTable}>
          <input placeholder="e.g. 11 or A1" value={tableNumber} onChange={e=>setTableNumber(e.target.value)} required/>
          <button className="btn btn-primary">Add table</button>
        </form>
      </section>
      <div className="table-grid">
        {tables.map(t=><div className="panel table-card" key={t._id}>
          <div className="table-card-head">
            <strong>Table {t.tableNumber}</strong>
            <div className="table-card-actions">
              <span className={t.isActive?"pill pill-green":"pill"}>{t.isActive?"Active":"Inactive"}</span>
              <button className="icon-btn danger" title={`Delete Table ${t.tableNumber}`} onClick={()=>deleteTable(t)}><Trash2 size={15}/></button>
            </div>
          </div>
          <button className="btn btn-light full" onClick={()=>makeQR(t)}><QrCode size={16}/> Generate QR</button>
          {qr[t._id] && <div className="qr-result">
            <img src={qr[t._id]} alt={`QR for table ${t.tableNumber}`}/>
            <a className="btn btn-primary btn-small" href={qr[t._id]} download={`table-${t.tableNumber}-qr.png`}>Download QR</a>
            <small>{window.location.origin}/table/{t.tableNumber}</small>
          </div>}
        </div>)}
      </div>
    </>}

    {tab==="staff" && <div className="two-col">
      <section className="panel">
        <h2>{editingStaff ? "Edit staff account" : "Create staff account"}</h2>
        <form className="form-grid" onSubmit={saveStaff}>
          <label>Full name<input value={staffForm.name} onChange={e=>setStaffForm({...staffForm,name:e.target.value})} required/></label>
          <label>Email<input type="email" value={staffForm.email} onChange={e=>setStaffForm({...staffForm,email:e.target.value})} required/></label>
          <label>
            {editingStaff ? "New password (optional)" : "Password"}
            <input
              type="password"
              minLength="8"
              placeholder={editingStaff ? "Leave blank to keep current" : "Minimum 8 characters"}
              value={staffForm.password}
              onChange={e=>setStaffForm({...staffForm,password:e.target.value})}
              required={!editingStaff}
            />
          </label>
          <label>Role
            <select value={staffForm.role} onChange={e=>setStaffForm({...staffForm,role:e.target.value})}>
              <option value="kitchen">Kitchen</option>
              <option value="waiter">Waiter</option>
              <option value="cashier">Cashier</option>
            </select>
          </label>
          <button className="btn btn-primary">{editingStaff ? "Update staff" : "Create account"}</button>
          {editingStaff && <button type="button" className="btn btn-light" onClick={cancelEditStaff}>Cancel</button>}
        </form>
      </section>
      <section className="panel">
        <h2>Staff members <span className="count">{staff.length}</span></h2>
        {staff.length === 0 ? (
          <p className="empty">No staff accounts yet.</p>
        ) : (
          <div className="item-list">
            {staff.map(s=><div className="list-row" key={s._id}>
              <div className="avatar">{s.name?.[0]}</div>
              <div className="grow"><strong>{s.name}</strong><small>{s.email}</small></div>
              <span className="pill">{s.role}</span>
              <button className="icon-btn" title={`Edit ${s.name}`} onClick={()=>startEditStaff(s)}><Pencil size={16}/></button>
              <button className="icon-btn danger" title={`Delete ${s.name}`} onClick={()=>deleteStaff(s)}><Trash2 size={16}/></button>
            </div>)}
          </div>
        )}
      </section>
    </div>}

    {tab==="security" && user?.role === "admin" && <section className="panel security-card">
      <h2>Change admin password</h2>
      <p className="muted col-sub">Update the password for your admin account ({user.email}).</p>
      {pwError && <div className="alert">{pwError}</div>}
      <form onSubmit={changeAdminPassword}>
        <label>Current password
          <input
            type="password"
            value={pwForm.currentPassword}
            onChange={e=>setPwForm({...pwForm, currentPassword: e.target.value})}
            required
          />
        </label>
        <label>New password
          <input
            type="password"
            minLength="8"
            placeholder="Minimum 8 characters"
            value={pwForm.newPassword}
            onChange={e=>setPwForm({...pwForm, newPassword: e.target.value})}
            required
          />
        </label>
        <label>Confirm new password
          <input
            type="password"
            minLength="8"
            value={pwForm.confirmPassword}
            onChange={e=>setPwForm({...pwForm, confirmPassword: e.target.value})}
            required
          />
        </label>
        <button className="btn btn-primary" disabled={pwBusy}>{pwBusy ? "Updating…" : "Change password"}</button>
      </form>
    </section>}
  </div>;
}

function Stat({label,value,icon}) { return <div className="panel stat"><div className="stat-icon">{icon}</div><div><small>{label}</small><strong>{value}</strong></div></div>; }

function Staff({user}) {
  const [orders,setOrders] = useState([]);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [selectedMethods, setSelectedMethods] = useState({});
  const [printingOrderId, setPrintingOrderId] = useState(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const handleAfterPrint = () => {
      if (mountedRef.current) setPrintingOrderId(null);
    };
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, []);

  function printBill(orderId) {
    setPrintingOrderId(orderId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  }

  const load = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data } = await api.get("/orders");
      if (!mountedRef.current) return;
      setOrders(data);
      setError("");
    } catch (e) {
      if (!mountedRef.current) return;
      if (e.response?.status !== 401) {
        setError(e.response?.data?.message || "Could not load orders");
      }
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [load]);

  async function changeStatus(order,status) {
    setBusy(order._id);
    try {
      const { data } = await api.patch(`/orders/${order._id}/status`,{orderStatus:status});
      setOrders(prev => {
        if (user.role === "kitchen" && !["Placed", "Preparing"].includes(data.orderStatus)) {
          return prev.filter(item => item._id !== data._id);
        }
        if (user.role === "waiter" && data.orderStatus !== "Ready") {
          return prev.filter(item => item._id !== data._id);
        }
        return prev.map(item => item._id === data._id ? data : item);
      });
      await load();
    }
    catch(e) { setError(e.response?.data?.message || "Status update failed"); }
    finally { setBusy(""); }
  }
  async function pay(order) {
    const paymentMethod = selectedMethods[order._id] || "Cash";
    setBusy(order._id);
    try {
      const { data } = await api.patch(`/orders/${order._id}/payment`,{paymentStatus:"Paid",paymentMethod});
      setOrders(prev => prev.map(item => item._id === data._id ? data : item));
      await load();
    } catch(e) { setError(e.response?.data?.message || "Payment update failed"); }
    finally { setBusy(""); }
  }

  const displayOrders = user.role === "cashier"
    ? [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    : orders;

  const title = user.role==="kitchen"?"Kitchen order queue":user.role==="waiter"?"Ready for delivery":"Cash counter";
  return <div className={printingOrderId ? "dashboard printing-single-bill" : "dashboard"}>
    <div className="page-heading">
      <div><div className="eyebrow">{user.role.toUpperCase()} WORKSPACE</div><h1>{title}</h1><p className="muted">{user.role==="kitchen"?"Oldest pending order appears first.":user.role==="waiter"?"Deliver each ready order to its table.":"Generate a bill and record customer payment."}</p></div>
      <button className="btn btn-light" onClick={load}><RefreshCw size={16}/> Refresh</button>
    </div>
    {error && <div className="alert">{error}</div>}
    {user.role==="kitchen" && <div className="notice">Queue is sorted oldest first · auto-refreshes every 4 seconds</div>}
    {user.role==="cashier" && <div className="notice">Orders are sorted newest first · auto-refreshes every 4 seconds</div>}
    {!displayOrders.length && <div className="panel empty-state"><ClipboardList size={34}/><h3>No orders waiting</h3><p className="muted">New orders will appear here automatically.</p></div>}
    <div className="orders-grid">
      {displayOrders.map(o => {
        const isPaid = o.paymentStatus === "Paid";
        const isPrintTarget = printingOrderId === o._id;
        return <article className={isPrintTarget ? "panel order-card print-target" : "panel order-card"} key={o._id}>
          {user.role === "cashier" && (
            <div className="bill-header">
              <div className="bill-brand">TableTap</div>
              <div className="bill-restaurant">Restaurant: —</div>
              <div className="bill-datetime">Date &amp; Time: {new Date(o.createdAt).toLocaleString()}</div>
            </div>
          )}
          <div className="order-top">
            <div><small>{o.orderNumber}</small><h2>Table {o.tableNumber}</h2></div>
            {user.role === "cashier" && isPaid ? (
              <span className="status status-paid">{formatPaymentLabel(o)}</span>
            ) : (
              <span className={`status status-${o.orderStatus.toLowerCase()}`}>{o.orderStatus}</span>
            )}
          </div>
          <div className="order-time"><Clock size={14}/> {new Date(o.createdAt).toLocaleString()}</div>
          <div className="order-items">{o.items.map((i,n)=><div key={n}><span>{i.quantity} × {i.name}</span><strong>{money(i.price*i.quantity)}</strong></div>)}</div>
          {o.notes && <p className="muted">Note: {o.notes}</p>}
          <div className="order-total"><span>Total</span><strong>{money(o.totalAmount)}</strong></div>

          {user.role==="kitchen" && <div className="button-row">
            {o.orderStatus==="Placed" && <button disabled={busy===o._id} className="btn btn-primary" onClick={()=>changeStatus(o,"Preparing")}>Start preparing</button>}
            {o.orderStatus==="Preparing" && <button disabled={busy===o._id} className="btn btn-primary" onClick={()=>changeStatus(o,"Ready")}>Mark ready</button>}
          </div>}

          {user.role==="waiter" && <button disabled={busy===o._id} className="btn btn-primary full" onClick={()=>changeStatus(o,"Delivered")}>Mark as delivered</button>}

          {user.role==="cashier" && <>
            <button className="btn btn-light full" onClick={()=>printBill(o._id)}><Printer size={16}/> Print bill</button>
            {isPaid ? (
              <div className="paid-banner">
                <CheckCircle size={15}/> <span>{formatPaymentLabel(o)}</span>
              </div>
            ) : (
              <div className="payment-row">
                <select
                  value={selectedMethods[o._id] || "Cash"}
                  onChange={e => setSelectedMethods(prev => ({ ...prev, [o._id]: e.target.value }))}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                </select>
                <button disabled={busy===o._id} className="btn btn-primary" onClick={()=>pay(o)}>Mark paid</button>
              </div>
            )}
          </>}
        </article>;
      })}
    </div>
  </div>;
}

function Customer() {
  const { tableNumber } = useParams();
  const storageKey = `tabletap_orders_${tableNumber}`;
  const [menu,setMenu] = useState([]);
  const [tableOk,setTableOk] = useState(false);
  const [cart,setCart] = useState([]);
  const [placedOrders, setPlacedOrders] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [error,setError] = useState("");
  const [notes,setNotes] = useState("");
  const [placing,setPlacing] = useState(false);

  useEffect(()=>{
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      setPlacedOrders(Array.isArray(saved) ? saved : []);
    } catch {
      setPlacedOrders([]);
    }
  }, [storageKey]);

  useEffect(()=>{
    (async()=>{
      try {
        const [,m]=await Promise.all([api.get(`/tables/${tableNumber}/public`),api.get("/menu")]);
        setTableOk(true);
        setMenu(m.data);
      } catch(e) { setError(e.response?.data?.message || "Unable to load this table."); }
    })();
  },[tableNumber]);

  const total = cart.reduce((s,i)=>s+i.price*i.quantity,0);
  function add(item) { setCart(old=>{const found=old.find(i=>i._id===item._id);return found?old.map(i=>i._id===item._id?{...i,quantity:i.quantity+1}:i):[...old,{...item,quantity:1}];}); }
  function quantity(id,delta) { setCart(old=>old.map(i=>i._id===id?{...i,quantity:i.quantity+delta}:i).filter(i=>i.quantity>0)); }

  async function placeOrder() {
    setError(""); setPlacing(true);
    try {
      const {data}=await api.post("/orders",{tableNumber,items:cart.map(i=>({menuItemId:i._id,quantity:i.quantity})),notes});
      const summary = {
        orderNumber: data.orderNumber,
        createdAt: data.createdAt || new Date().toISOString(),
        totalAmount: data.totalAmount
      };
      setPlacedOrders(prev => {
        const next = [...prev, summary];
        try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
        return next;
      });
      setCart([]);
      setNotes("");
    } catch(e){ setError(e.response?.data?.message||"Could not place order"); }
    finally{ setPlacing(false); }
  }

  if(error && !tableOk) return <div className="customer-wrap"><div className="panel empty-state"><h2>Table unavailable</h2><p>{error}</p><Link to="/" className="btn btn-light">Back home</Link></div></div>;
  const categories=[...new Set(menu.map(i=>i.category))];

  return <div className="customer-wrap">
    <div className="customer-head">
      <div><div className="eyebrow">WELCOME TO OUR RESTAURANT</div><h1>Our menu</h1><p className="muted">You are ordering from Table {tableNumber}</p></div>
      <div className="table-badge"><Utensils size={17}/> TABLE {tableNumber}</div>
    </div>
    {error && <div className="alert">{error}</div>}

    {placedOrders.length > 0 && <section className="panel confirmed-orders-panel">
      <div className="section-head">
        <div className="head-with-count">
          <h2>Your Orders</h2>
          <span className="count">{placedOrders.length}</span>
        </div>
        <span className="muted">Table {tableNumber}</span>
      </div>
      <div className="confirmed-orders-list">
        {placedOrders.map(o => (
          <div className="confirmed-order-line" key={o.orderNumber}>
            <strong className="confirmed-order-id">{o.orderNumber}</strong>
            <span className="confirmed-order-time"><Clock size={13}/> {formatTime(o.createdAt)}</span>
            <span className="status status-paid"><CheckCircle size={13}/> Order Confirmed</span>
          </div>
        ))}
      </div>
    </section>}

    <div className="customer-layout">
      <section className="menu-area">
        {categories.map(cat=><div className="category-block" key={cat}><h2>{cat}</h2><div className="food-grid">{menu.filter(i=>i.category===cat).map(item=><article className="food-card" key={item._id}>{item.image?<img className="food-image" src={item.image} alt={item.name}/>:<div className="food-image food-placeholder"><Utensils size={28}/></div>}<div className="food-info"><div><h3>{item.name}</h3><p>{item.description}</p></div><div className="food-buy"><strong>{money(item.price)}</strong><button className="btn btn-primary btn-small" onClick={()=>add(item)}><Plus size={15}/> Add</button></div></div></article>)}</div></div>)}
      </section>
      <aside className="panel cart-panel">
        <div className="section-head"><h2><ShoppingCart size={19}/> Your cart</h2><span className="count">{cart.reduce((s,i)=>s+i.quantity,0)}</span></div>
        {!cart.length?<p className="empty">Your cart is empty. Add something delicious!</p>:<><div className="cart-lines">{cart.map(i=><div className="cart-line" key={i._id}><div className="grow"><strong>{i.name}</strong><small>{money(i.price)} each</small></div><div className="qty"><button onClick={()=>quantity(i._id,-1)}>−</button><span>{i.quantity}</span><button onClick={()=>quantity(i._id,1)}>+</button></div></div>)}</div><label>Special instructions (optional)<textarea rows="2" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Less spicy, no onions…"/></label><div className="cart-total"><span>Total</span><strong>{money(total)}</strong></div><button className="btn btn-primary full" disabled={placing} onClick={placeOrder}>{placing?"Placing order…":"Place order"}</button></>}
      </aside>
    </div>
  </div>;
}

export default function App() {
  const auth=useAuth();
  return <Shell user={auth.user} logout={auth.logout}><Routes>
    <Route path="/" element={<Home/>}/>
    <Route path="/login" element={auth.user?<Navigate to={auth.user.role==="admin"?"/admin":"/staff"}/>:<Login onLogin={auth.login}/>}/>
    <Route path="/admin" element={<Protected user={auth.user} roles={["admin"]}><Admin user={auth.user}/></Protected>}/>
    <Route path="/staff" element={<Protected user={auth.user} roles={["kitchen","waiter","cashier"]}><Staff user={auth.user}/></Protected>}/>
    <Route path="/table/:tableNumber" element={<Customer/>}/>
    <Route path="*" element={<div className="panel empty-state"><h2>Page not found</h2><Link to="/" className="btn btn-primary">Go home</Link></div>}/>
  </Routes></Shell>;
}
