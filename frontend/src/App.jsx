
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, BarChart3, Database, Download,
  RefreshCw, ShieldCheck, LogOut, FileText, History, Radio,
  Menu, X, CheckCircle2, Clock3, Wifi, Users, UserPlus
} from "lucide-react";
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import api from "./api";

const clock = value =>
  new Date(value).toLocaleString([], {
    month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit"
  });

const timeOnly = value =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit", minute: "2-digit"
  });

const navItems = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "sensors", label: "Sensor monitoring", icon: Radio },
  { id: "alerts", label: "Alerts", icon: AlertTriangle },
  { id: "analytics", label: "Analytics & reports", icon: FileText },
  { id: "audit", label: "Audit records", icon: History },
  { id: "users", label: "User management", icon: Users }
];

function Login({ onSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      const { data } = await api.post("/auth/login", { email, password });
      localStorage.setItem("facility_token", data.access_token);
      onSuccess();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Login failed. Check that the backend is running."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="logo"><Activity /></div>
        <p className="kicker">RESEARCH SYSTEMS / DEMO ENVIRONMENT</p>
        <h1>Facility Monitor</h1>
        <p className="muted">
          Sign in to view synthetic sensor readings and alerts.
        </p>

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <p className="error">{error}</p>}

        <button className="primary wide" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function Metric({ icon: Icon, label, value, sub }) {
  return (
    <article className="metric">
      <div className="metric-icon"><Icon size={18} /></div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </article>
  );
}

function Empty({ children = "Nothing to display yet." }) {
  return (
    <div className="empty">
      <Database size={22} />
      <p>{children}</p>
    </div>
  );
}

export default function App() {
  const [logged, setLogged] = useState(
    !!localStorage.getItem("facility_token")
  );
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("overview");

  const [sensors, setSensors] = useState([]);
  const [readings, setReadings] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [audit, setAudit] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [users, setUsers] = useState([]);

  const [selected, setSelected] = useState("1");
  const [alertFilter, setAlertFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  // User creation form
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("operator");
  const [creatingUser, setCreatingUser] = useState(false);

  const isAdmin = user?.role === "admin";
  const canOperate = isAdmin || user?.role === "operator";

  const refresh = useCallback(async () => {
    try {
      const me = await api.get("/me");
      setUser(me.data);

      const [s, r, a, n, an] = await Promise.all([
        api.get("/sensors"),
        api.get("/readings?limit=500"),
        api.get("/alerts"),
        api.get("/analytics"),
        api.get("/anomalies?limit=300")
      ]);

      setSensors(s.data);
      setReadings(r.data);
      setAlerts(a.data);
      setAnalytics(n.data.sensors);
      setAnomalies(an.data.results);

      if (me.data.role === "admin") {
        const [au, us] = await Promise.all([
          api.get("/audit"),
          api.get("/users")
        ]);
        setAudit(au.data);
        setUsers(us.data);
      } else {
        setAudit([]);
        setUsers([]);
      }

      setError("");
    } catch (e) {
      if (e.response?.status === 401) {
        localStorage.removeItem("facility_token");
        setLogged(false);
        setUser(null);
      } else {
        setError(
          e.response?.data?.detail ||
          "Can't reach the API. Check backend connection."
        );
      }
    }
  }, []);

  useEffect(() => {
    if (!logged) return;

    refresh();
    const timer = setInterval(refresh, 5000);

    return () => clearInterval(timer);
  }, [logged, refresh]);

  async function generate() {
    setBusy(true);
    setNotice("");
    setError("");

    try {
      const { data } = await api.post("/simulation/tick");
      setNotice(`${data.created} synthetic readings generated successfully.`);
      await refresh();
    } catch (e) {
      setError(e.response?.data?.detail || "Could not generate readings.");
    } finally {
      setBusy(false);
    }
  }

  async function acknowledge(id) {
    setError("");

    try {
      await api.post(`/alerts/${id}/acknowledge`);
      setNotice(`Alert #${id} acknowledged.`);
      await refresh();
    } catch (e) {
      setError(
        e.response?.data?.detail ||
        "Could not acknowledge this alert."
      );
    }
  }

  async function createUser(e) {
    e.preventDefault();
    setCreatingUser(true);
    setError("");
    setNotice("");

    try {
      await api.post("/users", {
        email: newEmail.trim(),
        password: newPassword,
        role: newRole
      });

      setNewEmail("");
      setNewPassword("");
      setNewRole("operator");

      setNotice("User account created successfully.");
      await refresh();
    } catch (e) {
      setError(
        e.response?.data?.detail ||
        "Could not create user account."
      );
    } finally {
      setCreatingUser(false);
    }
  }

  async function toggleUserStatus(account) {
    setError("");
    setNotice("");

    try {
      await api.patch(`/users/${account.id}/status`, {
        is_active: !account.is_active
      });

      setNotice(
        `${account.email} ${account.is_active ? "deactivated" : "activated"}.`
      );

      await refresh();
    } catch (e) {
      setError(
        e.response?.data?.detail ||
        "Could not update account status."
      );
    }
  }

  function logout() {
    localStorage.removeItem("facility_token");
    setLogged(false);
    setUser(null);
    setPage("overview");
  }

  async function exportCsv() {
    try {
      const r = await api.get("/export/readings.csv", {
        responseType: "blob"
      });

      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "facility-readings.csv";
      a.click();
      URL.revokeObjectURL(url);

      setNotice("CSV report downloaded.");
    } catch {
      setError("CSV export failed.");
    }
  }

  function printReport() {
    window.print();
  }

  const open = alerts.filter(a => !a.acknowledged).length;

  const chart = useMemo(
    () =>
      [...readings]
        .reverse()
        .filter(
          r =>
            r.sensor_id === Number(selected) &&
            (!dateFrom || new Date(r.recorded_at) >= new Date(dateFrom)) &&
            (!dateTo ||
              new Date(r.recorded_at) <= new Date(`${dateTo}T23:59:59`))
        )
        .slice(-100)
        .map(r => ({
          ...r,
          time: timeOnly(r.recorded_at)
        })),
    [readings, selected, dateFrom, dateTo]
  );

  const filteredAlerts = alerts.filter(
    a =>
      alertFilter === "all" ||
      (alertFilter === "open" && !a.acknowledged) ||
      (alertFilter === "acknowledged" && a.acknowledged)
  );

  const flagged = anomalies.filter(x => x.is_anomaly);

  const latestFor = s => readings.find(r => r.sensor_id === s.id);

  if (!logged) {
    return <Login onSuccess={() => setLogged(true)} />;
  }

  // Prevent non-admin users from opening admin-only pages.
  const allowedPage =
    (page === "audit" || page === "users") && !isAdmin
      ? "overview"
      : page;

  const title =
    navItems.find(n => n.id === allowedPage)?.label || "Overview";

  return (
    <div className="layout">

      {/* SIDEBAR */}
      <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <div className="brand">
          <div className="logo"><Activity /></div>
          <div>
            <b>FACILITY MONITOR</b>
            <small>SIMULATION SUITE</small>
          </div>
          <button
            className="mobile-close"
            onClick={() => setMobileNav(false)}
          >
            <X size={18} />
          </button>
        </div>

        <p className="nav-label">WORKSPACE</p>

        {navItems
          .filter(item => {
            if (item.id === "audit" || item.id === "users") {
              return isAdmin;
            }
            return true;
          })
          .map(item => (
            <button
              key={item.id}
              className={`nav ${allowedPage === item.id ? "active" : ""}`}
              onClick={() => {
                setPage(item.id);
                setMobileNav(false);
              }}
            >
              <item.icon size={17} />
              {item.label}
              {item.id === "alerts" && <i>{open}</i>}
            </button>
          ))}

        <div className="side-bottom">
          <div className="secure">
            <ShieldCheck size={18} />
            Synthetic data only
          </div>

          <button className="logout" onClick={logout}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main">

        <header className="topbar">
          <div className="top-left">
            <button
              className="mobile-menu"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={18} />
            </button>
            <span>Workspace / {title}</span>
          </div>

          <div>
            <span className="online">● SYSTEM ONLINE</span>
            <span className="user">{user?.email}</span>
          </div>
        </header>

        <section className="heading">
          <div>
            <p className="kicker">MONITORING WORKSPACE</p>
            <h1>
              {allowedPage === "overview"
                ? "Facility overview"
                : title}
            </h1>
            <p className="muted">
              {allowedPage === "overview"
                ? "A live view of the synthetic monitoring environment."
                : "Explore synthetic monitoring data and system activity."}
            </p>
          </div>

          {canOperate && (
            <button
              className="primary"
              onClick={generate}
              disabled={busy}
            >
              <RefreshCw
                size={16}
                className={busy ? "spin" : ""}
              />
              {busy ? "Generating…" : "Generate readings"}
            </button>
          )}
        </section>

        <div className="banner">
          <ShieldCheck size={18} />
          <span>
            <b>Simulation mode:</b> all sensor values are synthetic and
            thresholds are illustrative. Not a real facility safety or
            control system.
          </span>
        </div>

        {error && <p className="error notice">{error}</p>}
        {notice && (
          <p className="success notice">
            <CheckCircle2 size={14} />
            {notice}
          </p>
        )}

        {/* OVERVIEW */}
        {allowedPage === "overview" && (
          <>
            <section className="metrics">
              <Metric
                icon={Activity}
                label="ACTIVE SENSORS"
                value={sensors.length}
                sub="Configured demo channels"
              />
              <Metric
                icon={AlertTriangle}
                label="OPEN ALERTS"
                value={open}
                sub="Awaiting acknowledgement"
              />
              <Metric
                icon={BarChart3}
                label="ANOMALIES FLAGGED"
                value={flagged.length}
                sub="Recent analysis window"
              />
              <Metric
                icon={Database}
                label="READINGS STORED"
                value={readings.length}
                sub="Latest 500 records"
              />
            </section>

            <section className="grid">
              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Sensor activity</h2>
                    <p>Recent synthetic readings</p>
                  </div>

                  <select
                    value={selected}
                    onChange={e => setSelected(e.target.value)}
                  >
                    {sensors.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chart}>
                      <CartesianGrid
                        stroke="#26364b"
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="time"
                        tick={{ fill: "#8494aa", fontSize: 10 }}
                        minTickGap={30}
                      />
                      <YAxis tick={{ fill: "#8494aa", fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          background: "#111e30",
                          border: "1px solid #304057",
                          borderRadius: 8
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="#58c0ad"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <small className="muted">
                  Choose one sensor to avoid comparing different measurement units.
                </small>
              </article>

              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Sensor health</h2>
                    <p>Latest available sample</p>
                  </div>
                  <span className="tag">{sensors.length} CHANNELS</span>
                </div>

                {sensors.map(s => {
                  const latest = latestFor(s);

                  return (
                    <div className="sensor" key={s.id}>
                      <div className="sensor-icon">
                        <Activity size={17} />
                      </div>
                      <div className="sensor-name">
                        <b>{s.name}</b>
                        <small>{s.kind} · {s.status}</small>
                      </div>
                      <div className="sensor-value">
                        <b>
                          {latest ? `${latest.value} ${s.unit}` : "—"}
                        </b>
                        <small>
                          {latest ? clock(latest.recorded_at) : "No sample"}
                        </small>
                      </div>
                    </div>
                  );
                })}
              </article>
            </section>

            <section className="grid bottom-grid">
              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Recent alerts</h2>
                    <p>Review simulated alerts</p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setPage("alerts")}
                  >
                    View all →
                  </button>
                </div>

                <AlertTable
                  rows={alerts.slice(0, 6)}
                  onAcknowledge={acknowledge}
                  canAcknowledge={canOperate}
                />
              </article>

              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Detection summary</h2>
                    <p>Recent sample-window analysis</p>
                  </div>
                </div>

                <AnalyticsRows rows={analytics} />

                <button className="export" onClick={exportCsv}>
                  <Download size={15} />
                  Export readings CSV
                </button>
              </article>
            </section>
          </>
        )}

        {/* SENSOR MONITORING */}
        {allowedPage === "sensors" && (
          <section className="panel page-panel">
            <div className="panel-title">
              <div>
                <h2>Sensor monitoring</h2>
                <p>Channel status, latest values and historical readings</p>
              </div>
              <span className="tag">
                <Wifi size={12} /> SYNTHETIC STREAM
              </span>
            </div>

            <div className="sensor-cards">
              {sensors.map(s => {
                const latest = latestFor(s);
                const count = readings.filter(
                  r => r.sensor_id === s.id
                ).length;

                return (
                  <div className="sensor-card" key={s.id}>
                    <div className="sensor-card-head">
                      <span className="sensor-icon">
                        <Activity size={17} />
                      </span>
                      <span className="status-pill">● {s.status}</span>
                    </div>
                    <h3>{s.name}</h3>
                    <p>{s.kind}</p>
                    <strong>
                      {latest ? `${latest.value} ${s.unit}` : "—"}
                    </strong>
                    <small>
                      Latest sample · {latest ? clock(latest.recorded_at) : "No data"}
                    </small>
                    <div className="sensor-foot">
                      <span>{count} loaded readings</span>
                      <span>Channel #{s.id}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="panel-title subheading">
              <div>
                <h2>Historical readings</h2>
                <p>Filter the chart by channel and date</p>
              </div>
              <select
                value={selected}
                onChange={e => setSelected(e.target.value)}
              >
                {sensors.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div className="filters">
              <label>
                From
                <input
                  type="date"
                  value={dateFrom}
                  onChange={e => setDateFrom(e.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={dateTo}
                  onChange={e => setDateTo(e.target.value)}
                />
              </label>
              <button
                className="secondary"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Clear filters
              </button>
            </div>

            <div className="chart tall">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart}>
                  <CartesianGrid stroke="#26364b" strokeDasharray="3 3" />
                  <XAxis dataKey="time" tick={{ fill: "#8494aa", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#8494aa", fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: "#111e30", border: "1px solid #304057" }} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#58c0ad"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <p className="muted">
              {chart.length} readings match the current filters.
              Different sensor units are not combined on the same scale.
            </p>
          </section>
        )}

        {/* ALERTS */}
        {allowedPage === "alerts" && (
          <section className="panel page-panel">
            <div className="panel-title">
              <div>
                <h2>Alert management</h2>
                <p>Review and acknowledge generated demo alerts</p>
              </div>

              <select
                value={alertFilter}
                onChange={e => setAlertFilter(e.target.value)}
              >
                <option value="all">All alerts</option>
                <option value="open">Open only</option>
                <option value="acknowledged">Acknowledged</option>
              </select>
            </div>

            <div className="alert-summary">
              <div><small>OPEN</small><b>{open}</b></div>
              <div><small>ACKNOWLEDGED</small><b>{alerts.length - open}</b></div>
              <div><small>TOTAL</small><b>{alerts.length}</b></div>
            </div>

            <AlertTable
              rows={filteredAlerts}
              onAcknowledge={acknowledge}
              canAcknowledge={canOperate}
            />
          </section>
        )}

        {/* ANALYTICS */}
        {allowedPage === "analytics" && (
          <section className="panel page-panel">
            <div className="panel-title">
              <div>
                <h2>Analytics & reports</h2>
                <p>
                  Statistical and machine-learning screening over recent
                  synthetic readings
                </p>
              </div>

              <div className="action-row">
                <button className="secondary" onClick={printReport}>
                  <FileText size={14} /> Print report
                </button>
                <button className="primary" onClick={exportCsv}>
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            <div className="banner compact">
              <ShieldCheck size={16} />
              Educational anomaly screening only. The algorithms are not
              validated safety or hazard detectors.
            </div>

            <AnalyticsRows rows={analytics} detailed />

            <div className="panel-title subheading">
              <div>
                <h2>Flagged sample explanations</h2>
                <p>Each flagged sample includes the rule that marked it unusual</p>
              </div>
              <span className="tag">{flagged.length} FLAGGED</span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>TIME</th>
                    <th>CHANNEL</th>
                    <th>VALUE</th>
                    <th>Z-SCORE</th>
                    <th>METHOD</th>
                    <th>EXPLANATION</th>
                  </tr>
                </thead>
                <tbody>
                  {flagged.slice(-100).reverse().map((x, i) => (
                    <tr key={`${x.reading_id}-${i}`}>
                      <td>{clock(x.recorded_at)}</td>
                      <td>
                        {sensors.find(s => s.id === x.sensor_id)?.name ||
                          `Sensor ${x.sensor_id}`}
                      </td>
                      <td>{x.value}</td>
                      <td>{x.z_score}</td>
                      <td>
                        {[
                          x.z_score_flag && "Z-score",
                          x.isolation_forest_flag && "Isolation Forest"
                        ].filter(Boolean).join(" + ")}
                      </td>
                      <td>{x.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {flagged.length === 0 && (
                <Empty>No unusual samples in the current analysis window.</Empty>
              )}
            </div>
          </section>
        )}

        {/* AUDIT RECORDS - ADMIN ONLY */}
        {allowedPage === "audit" && isAdmin && (
          <section className="panel page-panel">
            <div className="panel-title">
              <div>
                <h2>Audit records</h2>
                <p>Recent user actions recorded by the application</p>
              </div>
              <span className="tag">{audit.length} RECORDS</span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>EVENT</th>
                    <th>USER</th>
                    <th>DATE & TIME</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map(row => (
                    <tr key={row.id}>
                      <td>
                        <span className="audit-action">
                          <Clock3 size={13} />
                          {row.action}
                        </span>
                      </td>
                      <td>{row.user_email}</td>
                      <td>{clock(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {audit.length === 0 && (
                <Empty>No audit events have been recorded.</Empty>
              )}
            </div>
          </section>
        )}

        {/* USER MANAGEMENT - ADMIN ONLY */}
        {allowedPage === "users" && isAdmin && (
          <section className="panel page-panel">
            <div className="panel-title">
              <div>
                <h2>User management</h2>
                <p>Create accounts and manage user access to the system.</p>
              </div>
              <span className="tag">{users.length} ACCOUNTS</span>
            </div>

            <div className="user-form-section">
              <div className="panel-title">
                <div>
                  <h2><UserPlus size={17} /> Create new account</h2>
                  <p>New users can sign in with the credentials you create.</p>
                </div>
              </div>

              <form className="filters" onSubmit={createUser}>
                <label>
                  Email address
                  <input
                    type="email"
                    placeholder="user@example.com"
                    value={newEmail}
                    onChange={e => setNewEmail(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Password
                  <input
                    type="password"
                    placeholder="At least 12 characters"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    minLength={12}
                    required
                  />
                </label>

                <label>
                  User role
                  <select
                    value={newRole}
                    onChange={e => setNewRole(e.target.value)}
                  >
                    <option value="operator">Operator</option>
                    <option value="viewer">Viewer</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>

                <button
                  className="primary"
                  type="submit"
                  disabled={creatingUser}
                >
                  <UserPlus size={15} />
                  {creatingUser ? "Creating…" : "Create account"}
                </button>
              </form>
            </div>

            <div className="panel-title subheading">
              <div>
                <h2>Registered accounts</h2>
                <p>Activate or deactivate existing accounts.</p>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>USER ID</th>
                    <th>EMAIL</th>
                    <th>ROLE</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>

                <tbody>
                  {users.map(account => (
                    <tr key={account.id}>
                      <td>#{account.id}</td>
                      <td>{account.email}</td>
                      <td>
                        <span className="tag">{account.role}</span>
                      </td>
                      <td>
                        {account.is_active ? (
                          <span className="ack">Active</span>
                        ) : (
                          <span className="open-status">Inactive</span>
                        )}
                      </td>
                      <td>
                        {account.id === user?.id ? (
                          <span className="muted">Current account</span>
                        ) : (
                          <button
                            className="link-button"
                            onClick={() => toggleUserStatus(account)}
                          >
                            {account.is_active ? "Deactivate" : "Activate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {users.length === 0 && (
                <Empty>No user accounts found.</Empty>
              )}
            </div>
          </section>
        )}

        <footer>
          Facility Monitor · Educational software simulation
          <span>
            Auto-refreshes every 5 seconds · {user?.role}
          </span>
        </footer>
      </main>
    </div>
  );
}

function AlertTable({
  rows,
  onAcknowledge,
  canAcknowledge = true
}) {
  return rows.length === 0 ? (
    <Empty>No alerts match this filter.</Empty>
  ) : (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>LEVEL</th>
            <th>MESSAGE</th>
            <th>CREATED</th>
            <th>STATUS</th>
            {canAcknowledge && <th>ACTION</th>}
          </tr>
        </thead>

        <tbody>
          {rows.map(a => (
            <tr key={a.id}>
              <td>
                <span className={`severity ${a.severity}`}>
                  {a.severity}
                </span>
              </td>
              <td>{a.message}</td>
              <td>{clock(a.created_at)}</td>
              <td>
                {a.acknowledged ? (
                  <span className="ack">Acknowledged</span>
                ) : (
                  <span className="open-status">Open</span>
                )}
              </td>
              {canAcknowledge && (
                <td>
                  {!a.acknowledged && (
                    <button
                      className="link-button"
                      onClick={() => onAcknowledge(a.id)}
                    >
                      Acknowledge
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AnalyticsRows({ rows, detailed = false }) {
  return rows.length === 0 ? (
    <Empty>Generate readings to populate analytics.</Empty>
  ) : (
    <div className="analytics-list">
      {rows.map(x => (
        <div className="analysis" key={x.sensor_id}>
          <span>
            {x.sensor_name}
            <small>
              {x.count} readings analysed
              {detailed ? ` · ${x.method || "Combined screening"}` : ""}
            </small>
          </span>
          <b>
            {x.anomalies}
            <small>flagged</small>
          </b>
        </div>
      ))}
    </div>
  );
}
