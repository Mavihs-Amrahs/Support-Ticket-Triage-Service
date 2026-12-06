import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, ArrowUpRight, BarChart3, Bell, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Inbox, LayoutDashboard, LifeBuoy,
  Moon, Plus, Search, Send, ShieldCheck, SlidersHorizontal, Sun, Ticket, X
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import {
  createTicket, getCategories, getOverview, getTickets, updateStatus
} from "./services/api";

const palette = ["#756cf2", "#20a486", "#e9a34c", "#e36e7b", "#8a94a6"];
const emptyForm = {
  customer_name: "", customer_email: "", subject: "", description: ""
};
const demoTickets = [
  {
    id: 1048, customer_name: "Olivia Rhye", customer_email: "olivia@acme.co",
    subject: "Charged twice for my subscription",
    description: "I was charged twice for this month's subscription.",
    status: "Open", created_at: new Date().toISOString(),
    classification: { category: "Billing", priority: "Critical", reason: "Duplicate charge reported.", sentiment: "Frustrated", method: "demo" }
  },
  {
    id: 1047, customer_name: "Phoenix Baker", customer_email: "phoenix@acme.co",
    subject: "Unable to access my account",
    description: "I cannot log into my account after resetting my password.",
    status: "In Progress", created_at: new Date().toISOString(),
    classification: { category: "Account", priority: "High", reason: "Account access issue.", sentiment: "Neutral", method: "demo" }
  },
  {
    id: 1046, customer_name: "Lana Steiner", customer_email: "lana@acme.co",
    subject: "Order delivery is delayed",
    description: "My package has not arrived yet.",
    status: "Open", created_at: new Date().toISOString(),
    classification: { category: "Shipping", priority: "Medium", reason: "Delivery delay.", sentiment: "Neutral", method: "demo" }
  },
  {
    id: 1045, customer_name: "Demi Wilkinson", customer_email: "demi@acme.co",
    subject: "Question about invoice",
    description: "Can you explain the latest invoice?",
    status: "Resolved", created_at: new Date().toISOString(),
    classification: { category: "Billing", priority: "Low", reason: "General invoice question.", sentiment: "Neutral", method: "demo" }
  }
];

function priorityClass(priority) {
  return "priority " + String(priority || "low").toLowerCase();
}
function statusClass(status) {
  return "status " + String(status || "open").toLowerCase().replace(" ", "-");
}
function StatCard({ icon: Icon, label, value, note, tone }) {
  return <div className="stat-card">
    <div className={"stat-icon " + tone}><Icon size={19} /></div>
    <span className="stat-label">{label}</span>
    <div className="stat-value">{Number(value || 0).toLocaleString()}</div>
    <div className="stat-note">{note}</div>
  </div>;
}

export default function App() {
  const [tickets, setTickets] = useState(demoTickets);
  const [stats, setStats] = useState({
    total_tickets: 1284, open_tickets: 48, critical_tickets: 8,
    resolved_tickets: 1210, in_progress: 26
  });
  const [categoryData, setCategoryData] = useState([
    { category: "Billing", count: 34 }, { category: "Technical", count: 28 },
    { category: "Account", count: 18 }, { category: "Shipping", count: 12 },
    { category: "General", count: 8 }
  ]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All tickets");
  const [active, setActive] = useState("Overview");
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [apiOnline, setApiOnline] = useState(false);
  const [notice, setNotice] = useState("");
  const [theme, setTheme] = useState(() => window.localStorage.getItem("triagedesk-theme") || "light");

  async function refresh() {
    try {
      const results = await Promise.all([
        getTickets({ limit: 100 }), getOverview(), getCategories()
      ]);
      setTickets(results[0].items);
      setStats(results[1]);
      setCategoryData(results[2]);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    }
  }
  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("triagedesk-theme", theme);
  }, [theme]);

  const visibleTickets = useMemo(() => tickets.filter((ticket) => {
    const text = [
      ticket.subject, ticket.customer_name, ticket.customer_email
    ].join(" ").toLowerCase();
    const matchesQuery = text.includes(query.toLowerCase());
    const matchesFilter =
      filter === "All tickets" ||
      (filter === "Critical"
        ? ticket.classification?.priority === "Critical"
        : ticket.status === filter);
    return matchesQuery && matchesFilter;
  }), [tickets, query, filter]);

  async function submitTicket(event) {
    event.preventDefault();
    setLoading(true);
    try {
      const created = await createTicket(form);
      setTickets((current) => [created, ...current]);
      setSelected(created);
      setShowCreate(false);
      setForm(emptyForm);
      setNotice("Ticket created and classified successfully.");
      refresh();
    } catch (error) {
      setNotice("Could not create ticket: " + error.message);
    } finally {
      setLoading(false);
    }
  }

  async function changeStatus(ticket, status) {
    try {
      const updated = await updateStatus(ticket.id, status);
      setTickets((current) =>
        current.map((item) => item.id === ticket.id ? updated : item)
      );
      setSelected(updated);
      refresh();
    } catch (error) {
      setNotice("Status update failed: " + error.message);
    }
  }

  const navItems = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "All tickets", icon: Inbox },
    { label: "Analytics", icon: BarChart3 }
  ];

  return <div className={"app-shell " + (theme === "dark" ? "theme-dark" : "")}>
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><LifeBuoy size={21} /></div>
        <div><b>triage<span>desk</span></b><small>BUILT BY SHIVAM · PORTFOLIO</small></div>
      </div>
      <div className="workspace">
        <div className="workspace-avatar">S</div>
        <div><b>Shivam\'s Workspace</b><small>Personal project</small></div>
        <ChevronDown size={15} />
      </div>
      <div className="nav-label">WORKSPACE</div>
      {navItems.map((item) => <button
        key={item.label}
        className={"nav-item " + (active === item.label ? "active" : "")}
        onClick={() => { setActive(item.label); setFilter("All tickets"); }}
      >
        <item.icon size={18} />{item.label}
        {item.label === "All tickets" && <span className="nav-count">{stats.open_tickets}</span>}
      </button>)}
      <div className="nav-label second">QUICK FILTERS</div>
      {["Open", "Critical", "In Progress", "Resolved"].map((item, index) =>
        <button key={item} className="nav-item sub"
          onClick={() => { setActive("All tickets"); setFilter(item); }}>
          <span className={"dot dot-" + index} />{item}
        </button>
      )}
      <div className="sidebar-bottom">
        <div className="help-card">
          <CircleHelp size={17} />
          <b>Need a hand?</b>
          <p>Visit the help center for tips and product guides.</p>
          <button onClick={() => setNotice("Help center documentation can be connected here.")}>Open help center ↗</button>
        </div>
        <div className="profile">
          <div className="avatar">SS</div>
          <div><b>Shivam Sharma</b><small>Developer · Project owner</small></div>
          <ChevronDown size={15} />
        </div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar">
        <div className="breadcrumb">Workspace <span>/</span> <b>{active}</b></div>
        <div className="top-actions">
          <button
            className="theme-toggle"
            onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <div className={"api-pill " + (apiOnline ? "online" : "")}>
            <i />{apiOnline ? "API connected" : "Demo preview"}
          </div>
          <button className="icon-button" aria-label="Notifications"><Bell size={18} /><i /></button>
          <div className="mini-avatar">JD</div>
        </div>
      </header>

      <div className="content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">SUPPORT OPERATIONS</div>
            <h1>{active === "Overview" ? "Welcome to TriageDesk, Shivam" : active}</h1>
            <p>Here's what's happening with your support queue.</p>
          </div>
          <button className="primary-button" onClick={() => setShowCreate(true)}>
            <Plus size={17} /> Create ticket
          </button>
        </div>

        {notice && <div className="notice">
          <span>{notice}</span><button onClick={() => setNotice("")}><X size={15} /></button>
        </div>}

        {active !== "Analytics" && <section className="stats-grid">
          <StatCard icon={Ticket} label="Total tickets" value={stats.total_tickets} note="All time" tone="purple" />
          <StatCard icon={Inbox} label="Open tickets" value={stats.open_tickets} note="Waiting for support" tone="blue" />
          <StatCard icon={AlertCircle} label="Critical priority" value={stats.critical_tickets} note="Needs attention" tone="red" />
          <StatCard icon={CheckCircle2} label="Resolved tickets" value={stats.resolved_tickets} note="Successfully closed" tone="green" />
        </section>}

        {active !== "All tickets" && <section className="charts-grid">
          <div className="panel chart-panel">
            <div className="panel-heading">
              <div><h3>Ticket volume</h3><p>Illustrative weekly activity</p></div>
              <span className="chart-period">Last 7 days</span>
            </div>
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { day: "Mon", tickets: 28 }, { day: "Tue", tickets: 38 },
                  { day: "Wed", tickets: 31 }, { day: "Thu", tickets: 52 },
                  { day: "Fri", tickets: 43 }, { day: "Sat", tickets: 34 },
                  { day: "Sun", tickets: 46 }
                ]}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4" />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#9299a7", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9299a7", fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="tickets" fill="#766cf4" radius={[5, 5, 0, 0]} barSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="panel chart-panel">
            <div className="panel-heading">
              <div><h3>Tickets by category</h3><p>Current category breakdown</p></div>
              <Activity size={17} color="#969baa" />
            </div>
            <div className="donut-wrap">
              <ResponsiveContainer width="58%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="count" nameKey="category" innerRadius={54} outerRadius={76} paddingAngle={3}>
                    {categoryData.map((item, index) => <Cell key={item.category} fill={palette[index % palette.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="legend">
                {categoryData.map((item, index) => <div key={item.category}>
                  <i style={{ background: palette[index % palette.length] }} />
                  {item.category}<b>{item.count}</b>
                </div>)}
              </div>
            </div>
          </div>
        </section>}

        <section className="panel tickets-panel">
          <div className="panel-heading ticket-heading">
            <div><h3>{active === "Analytics" ? "Category performance" : "Recent tickets"}</h3>
              <p>Track, prioritize and resolve customer requests.</p></div>
            <button className="outline-button" onClick={() => { setActive("All tickets"); setFilter("All tickets"); }}>
              View all tickets <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="table-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input placeholder="Search tickets..." value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <button className="filter-button" onClick={() => setFilter(filter === "All tickets" ? "Open" : "All tickets")}>
              <SlidersHorizontal size={15} /> Filter {filter !== "All tickets" && <span>1</span>}
            </button>
            <button className="filter-button" onClick={() => setNotice("Tickets are ordered by priority, then newest first.")}>
              Sort: Priority <ChevronDown size={14} />
            </button>
          </div>

          {active === "Analytics" ? <div className="category-list">
            {categoryData.map((item, index) => <div className="category-row" key={item.category}>
              <span className="category-icon" style={{ color: palette[index % palette.length] }}><BarChart3 size={17} /></span>
              <b>{item.category}</b>
              <div className="progress"><i style={{ width: Math.min(item.count, 100) + "%", background: palette[index % palette.length] }} /></div>
              <strong>{item.count}</strong>
            </div>)}
          </div> : <div className="table-wrap">
            <table>
              <thead><tr><th>TICKET</th><th>CUSTOMER</th><th>CATEGORY</th><th>PRIORITY</th><th>STATUS</th><th>CREATED</th></tr></thead>
              <tbody>
                {visibleTickets.map((ticket) => <tr key={ticket.id} onClick={() => setSelected(ticket)}>
                  <td><b className="ticket-title">{ticket.subject}</b><small className="ticket-id">#{ticket.id}</small></td>
                  <td><div className="customer">
                    <div className="customer-avatar">{ticket.customer_name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</div>
                    <div><b>{ticket.customer_name}</b><small>{ticket.customer_email}</small></div>
                  </div></td>
                  <td><span className="category-tag">{ticket.classification?.category}</span></td>
                  <td><span className={priorityClass(ticket.classification?.priority)}><i />{ticket.classification?.priority}</span></td>
                  <td><span className={statusClass(ticket.status)}>{ticket.status}</span></td>
                  <td className="date-cell">{new Date(ticket.created_at).toLocaleDateString()}</td>
                </tr>)}
                {!visibleTickets.length && <tr><td colSpan="6" className="empty">No tickets match your search or filter.</td></tr>}
              </tbody>
            </table>
          </div>}
          <div className="table-footer">
            <span>Showing <b>{visibleTickets.length}</b> of <b>{tickets.length}</b> tickets</span>
            <span className="footer-muted">Priority-first ordering</span>
          </div>
        </section>

        <footer>© 2026 TriageDesk · Designed & built by Shivam Sharma.
          <span><i /> API health is checked when data loads</span></footer>
      </div>
    </main>

    {showCreate && <div className="overlay" onClick={() => setShowCreate(false)}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div><h2>Create a support ticket</h2><p>AI will classify and prioritize this ticket.</p></div>
          <button onClick={() => setShowCreate(false)}><X /></button>
        </div>
        <form onSubmit={submitTicket}>
          <label>Customer name<input required minLength="2" value={form.customer_name} onChange={(event) => setForm({ ...form, customer_name: event.target.value })} placeholder="Alex Morgan" /></label>
          <label>Customer email<input required type="email" value={form.customer_email} onChange={(event) => setForm({ ...form, customer_email: event.target.value })} placeholder="alex@company.com" /></label>
          <label>Subject<input required minLength="4" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} placeholder="Briefly describe the issue" /></label>
          <label>Description<textarea required minLength="10" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Tell us what happened..." /></label>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setShowCreate(false)}>Cancel</button>
            <button className="primary-button" disabled={loading}>
              {loading ? "Classifying..." : <><Send size={15} /> Submit ticket</>}
            </button>
          </div>
        </form>
      </div>
    </div>}

    {selected && <div className="overlay drawer-overlay" onClick={() => setSelected(null)}>
      <div className="detail-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-head"><span className="eyebrow">TICKET #{selected.id}</span><button onClick={() => setSelected(null)}><X /></button></div>
        <h2>{selected.subject}</h2>
        <div className="drawer-customer">
          <div className="customer-avatar">{selected.customer_name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</div>
          <div><b>{selected.customer_name}</b><small>{selected.customer_email}</small></div>
        </div>
        <div className="drawer-section"><h4>DESCRIPTION</h4><p>{selected.description}</p></div>
        <div className="ai-card">
          <div className="ai-title"><ShieldCheck size={18} /> AI classification
            <span>{selected.classification?.method === "groq" ? "GROQ AI" : selected.classification?.method === "rules" ? "RULE-BASED" : "DEMO DATA"}</span>
          </div>
          <div className="ai-grid">
            <div><small>CATEGORY</small><b>{selected.classification?.category}</b></div>
            <div><small>PRIORITY</small><b className={priorityClass(selected.classification?.priority)}>{selected.classification?.priority}</b></div>
            <div><small>SENTIMENT</small><b>{selected.classification?.sentiment}</b></div>
          </div>
          <p>{selected.classification?.reason}</p>
        </div>
        <div className="drawer-section"><h4>UPDATE STATUS</h4>
          <select value={selected.status} onChange={(event) => changeStatus(selected, event.target.value)}>
            <option>Open</option><option>In Progress</option><option>Resolved</option><option>Closed</option>
          </select>
        </div>
        <div className="drawer-date"><Clock3 size={15} /> Created {new Date(selected.created_at).toLocaleString()}</div>
      </div>
    </div>}
  </div>;
}
