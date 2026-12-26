
import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, BarChart3, Database,
  Download, RefreshCw, ShieldCheck, LogOut
} from "lucide-react";
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import api from "./api";

const clock = v =>
  new Date(v).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });

function Login({ onSuccess }) {
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("ChangeMe123!");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");

    try {
      const { data } = await api.post("/auth/login", {
        email,
        password
      });

      localStorage.setItem("facility_token", data.access_token);
      onSuccess();
    } catch {
      setError("Login failed. Check that the backend is running.");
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

        <button className="primary wide">Sign in</button>
        <small className="muted">
          Demo: admin@example.com / ChangeMe123!
        </small>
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

export default function App() {
  const [logged, setLogged] = useState(
    !!localStorage.getItem("facility_token")
  );

  const [user, setUser] = useState(null);
  const [sensors, setSensors] = useState([]);
  const [readings, setReadings] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [audit, setAudit] = useState([]);
  const [selected, setSelected] = useState("all");
  const [activePage, setActivePage] = useState("overview");
  const [error, setError] = useState("");

  const pageTitles = {
    overview: "Overview",
    sensors: "Sensor Monitoring",
    alerts: "Alerts",
    audit: "Audit Records"
  };

  async function refresh() {
    try {
      const [me, s, r, a, n, logs] = await Promise.all([
        api.get("/me"),
        api.get("/sensors"),
        api.get("/readings?limit=150"),
        api.get("/alerts"),
        api.get("/analytics"),
        api.get("/audit")
      ]);

      setUser(me.data);
      setSensors(s.data);
      setReadings(r.data);
      setAlerts(a.data);
      setAnalytics(n.data.sensors);
      setAudit(logs.data);
      setError("");
    } catch (e) {
      if (e.response?.status === 401) {
        localStorage.removeItem("facility_token");
        setLogged(false);
      } else {
        setError("Can't reach API. Start the backend on port 8000.");
      }
    }
  }

  useEffect(() => {
    if (!logged) return;

    refresh();
    const timer = setInterval(refresh, 5000);

    return () => clearInterval(timer);
  }, [logged]);

  async function generate() {
    try {
      await api.post("/simulation/tick");
      await refresh();
    } catch {
      setError("Could not generate readings.");
    }
  }

  async function acknowledge(id) {
    try {
      await api.post(`/alerts/${id}/acknowledge`);
      await refresh();
    } catch {
      setError("Could not acknowledge alert.");
    }
  }

  function logout() {
    localStorage.removeItem("facility_token");
    setLogged(false);
    setUser(null);
  }

  async function exportCsv() {
    try {
      const r = await api.get("/export/readings.csv", {
        responseType: "blob"
      });

      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");

      a.href = url;
      a.download = "sensor-readings.csv";
      a.click();

      URL.revokeObjectURL(url);
    } catch {
      setError("Could not export readings.");
    }
  }

  const chart = useMemo(
    () =>
      [...readings]
        .reverse()
        .filter(
          r => selected === "all" ||
            r.sensor_id === Number(selected)
        )
        .slice(-50)
        .map(r => ({
          ...r,
          time: clock(r.recorded_at)
        })),
    [readings, selected]
  );

  const open = alerts.filter(a => !a.acknowledged).length;

  if (!logged) {
    return <Login onSuccess={() => setLogged(true)} />;
  }

  return (
    <div className="layout">

      {/* SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="logo"><Activity /></div>
          <div>
            <b>FACILITY MONITOR</b>
            <small>SIMULATION SUITE</small>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <div
          className={`nav ${activePage === "overview" ? "active" : ""}`}
          onClick={() => setActivePage("overview")}
        >
          <BarChart3 size={17} /> Overview
        </div>

        <div
          className={`nav ${activePage === "sensors" ? "active" : ""}`}
          onClick={() => setActivePage("sensors")}
        >
          <Activity size={17} /> Sensor monitoring
        </div>

        <div
          className={`nav ${activePage === "alerts" ? "active" : ""}`}
          onClick={() => setActivePage("alerts")}
        >
          <AlertTriangle size={17} />
          Alerts <i>{open}</i>
        </div>

        <div
          className={`nav ${activePage === "audit" ? "active" : ""}`}
          onClick={() => setActivePage("audit")}
        >
          <Database size={17} /> Audit records
        </div>

        <div className="side-bottom">
          <div className="secure">
            <ShieldCheck size={18} /> Synthetic data only
          </div>

          <button className="logout" onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main">

        <header className="topbar">
          <span>Workspace / {pageTitles[activePage]}</span>
          <div>
            <span className="online">● SYSTEM ONLINE</span>
            <span className="user">{user?.email}</span>
          </div>
        </header>

        {error && <p className="error notice">{error}</p>}

        {/* OVERVIEW PAGE */}
        {activePage === "overview" && (
          <>
            <section className="heading">
              <div>
                <p className="kicker">MONITORING OVERVIEW</p>
                <h1>Facility overview</h1>
                <p className="muted">
                  A live view of the synthetic monitoring environment.
                </p>
              </div>

              <button className="primary" onClick={generate}>
                <RefreshCw size={16} /> Generate readings
              </button>
            </section>

            <div className="banner">
              <ShieldCheck size={18} />
              <span>
                <b>Simulation mode:</b> all sensor values are synthetic
                and thresholds are illustrative. Not a real facility
                safety or control system.
              </span>
            </div>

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
                value={analytics.reduce(
                  (n, x) => n + x.anomalies, 0
                )}
                sub="Recent sample windows"
              />

              <Metric
                icon={Database}
                label="READINGS STORED"
                value={readings.length}
                sub="Latest API sample"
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
                    <option value="all">All sensors</option>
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
                      <YAxis
                        tick={{ fill: "#8494aa", fontSize: 10 }}
                      />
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
                  Select one sensor to avoid comparing different
                  measurement units.
                </small>
              </article>

              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Sensor status</h2>
                    <p>Latest available value</p>
                  </div>
                  <span className="tag">LIVE</span>
                </div>

                {sensors.map(s => {
                  const latest = readings.find(
                    r => r.sensor_id === s.id
                  );

                  return (
                    <div className="sensor" key={s.id}>
                      <div className="sensor-icon">
                        <Activity size={17} />
                      </div>

                      <div className="sensor-name">
                        <b>{s.name}</b>
                        <small>{s.kind}</small>
                      </div>

                      <div className="sensor-value">
                        <b>
                          {latest
                            ? `${latest.value} ${s.unit}`
                            : "—"}
                        </b>
                        <small>Latest value</small>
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
                  <span className="tag">{alerts.length} total</span>
                </div>

                {alerts.length === 0 ? (
                  <p className="muted">
                    No alerts yet. Generate readings to populate the demo.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>LEVEL</th>
                          <th>MESSAGE</th>
                          <th>STATUS</th>
                          <th></th>
                        </tr>
                      </thead>

                      <tbody>
                        {alerts.slice(0, 10).map(a => (
                          <tr key={a.id}>
                            <td>
                              <span className={`severity ${a.severity}`}>
                                {a.severity}
                              </span>
                            </td>
                            <td>{a.message}</td>
                            <td>
                              {a.acknowledged
                                ? "Acknowledged"
                                : "Open"}
                            </td>
                            <td>
                              {!a.acknowledged && (
                                <button
                                  className="link-button"
                                  onClick={() => acknowledge(a.id)}
                                >
                                  Acknowledge
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>

              <article className="panel">
                <div className="panel-title">
                  <div>
                    <h2>Detection summary</h2>
                    <p>Recent sample-window analysis</p>
                  </div>
                </div>

                {analytics.map(x => (
                  <div className="analysis" key={x.sensor_id}>
                    <span>
                      {x.sensor_name}
                      <small>{x.count} readings analysed</small>
                    </span>
                    <b>{x.anomalies}</b>
                  </div>
                ))}

                <button className="export" onClick={exportCsv}>
                  <Download size={15} /> Export readings CSV
                </button>
              </article>
            </section>
          </>
        )}

        {/* SENSOR MONITORING PAGE */}
        {activePage === "sensors" && (
          <>
            <section className="heading">
              <div>
                <p className="kicker">MONITORING SYSTEM</p>
                <h1>Sensor monitoring</h1>
                <p className="muted">
                  Monitor configured sensors and their latest readings.
                </p>
              </div>

              <button className="primary" onClick={generate}>
                <RefreshCw size={16} /> Generate readings
              </button>
            </section>

            <section className="metrics">
              <Metric
                icon={Activity}
                label="TOTAL SENSORS"
                value={sensors.length}
                sub="Configured channels"
              />
              <Metric
                icon={Database}
                label="TOTAL READINGS"
                value={readings.length}
                sub="Latest API sample"
              />
            </section>

            <article className="panel">
              <div className="panel-title">
                <div>
                  <h2>Sensor readings</h2>
                  <p>Latest recorded sensor values</p>
                </div>

                <select
                  value={selected}
                  onChange={e => setSelected(e.target.value)}
                >
                  <option value="all">All sensors</option>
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
                    <XAxis dataKey="time" />
                    <YAxis />
                    <Tooltip />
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

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>SENSOR</th>
                      <th>TYPE</th>
                      <th>LATEST VALUE</th>
                      <th>UNIT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>

                  <tbody>
                    {sensors.map(s => {
                      const latest = readings.find(
                        r => r.sensor_id === s.id
                      );

                      return (
                        <tr key={s.id}>
                          <td>{s.name}</td>
                          <td>{s.kind}</td>
                          <td>{latest?.value ?? "—"}</td>
                          <td>{s.unit}</td>
                          <td>
                            <span className="tag">
                              {latest ? "Active" : "No readings"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </article>
          </>
        )}

        {/* ALERTS PAGE */}
        {activePage === "alerts" && (
          <>
            <section className="heading">
              <div>
                <p className="kicker">EVENT MANAGEMENT</p>
                <h1>Alerts</h1>
                <p className="muted">
                  Review and acknowledge generated monitoring alerts.
                </p>
              </div>
            </section>

            <section className="metrics">
              <Metric
                icon={AlertTriangle}
                label="TOTAL ALERTS"
                value={alerts.length}
                sub="Recorded alerts"
              />
              <Metric
                icon={Activity}
                label="OPEN ALERTS"
                value={open}
                sub="Awaiting acknowledgement"
              />
            </section>

            <article className="panel">
              <div className="panel-title">
                <div>
                  <h2>All alerts</h2>
                  <p>Alert history from the backend</p>
                </div>
                <span className="tag">{alerts.length} total</span>
              </div>

              {alerts.length === 0 ? (
                <p className="muted">
                  No alerts available. Generate readings to populate alerts.
                </p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>LEVEL</th>
                        <th>MESSAGE</th>
                        <th>CREATED</th>
                        <th>STATUS</th>
                        <th>ACTION</th>
                      </tr>
                    </thead>

                    <tbody>
                      {alerts.map(a => (
                        <tr key={a.id}>
                          <td>{a.id}</td>
                          <td>
                            <span className={`severity ${a.severity}`}>
                              {a.severity}
                            </span>
                          </td>
                          <td>{a.message}</td>
                          <td>{new Date(a.created_at).toLocaleString()}</td>
                          <td>
                            {a.acknowledged
                              ? "Acknowledged"
                              : "Open"}
                          </td>
                          <td>
                            {!a.acknowledged && (
                              <button
                                className="link-button"
                                onClick={() => acknowledge(a.id)}
                              >
                                Acknowledge
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </>
        )}

        {/* AUDIT RECORDS PAGE */}
        {activePage === "audit" && (
          <>
            <section className="heading">
              <div>
                <p className="kicker">SYSTEM HISTORY</p>
                <h1>Audit records</h1>
                <p className="muted">
                  Track recorded user actions and system activity.
                </p>
              </div>
            </section>

            <section className="metrics">
              <Metric
                icon={Database}
                label="AUDIT RECORDS"
                value={audit.length}
                sub="Latest stored records"
              />
            </section>

            <article className="panel">
              <div className="panel-title">
                <div>
                  <h2>Activity history</h2>
                  <p>Records retrieved from the audit database</p>
                </div>
                <span className="tag">{audit.length} records</span>
              </div>

              {audit.length === 0 ? (
                <p className="muted">
                  No audit records available yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>USER</th>
                        <th>ACTION</th>
                        <th>DATE & TIME</th>
                      </tr>
                    </thead>

                    <tbody>
                      {audit.map(record => (
                        <tr key={record.id}>
                          <td>{record.id}</td>
                          <td>{record.user_email}</td>
                          <td>{record.action}</td>
                          <td>
                            {new Date(record.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </>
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
