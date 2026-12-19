import { useEffect, useState, useContext, createContext } from "react";

const Ctx = createContext({});
const H = { "Content-Type": "application/json" };
const q = (p, c) => `/api${p}${p.includes("?") ? "&" : "?"}customer=${encodeURIComponent(c)}`;
const post = (t, b) => fetch(`/api/t/${t}`, { method: "POST", headers: H, body: JSON.stringify(b) });
const patch = (t, id, b) => fetch(`/api/t/${t}/${id}`, { method: "PATCH", headers: H, body: JSON.stringify(b) });

function useGet(path, tick = 0) {
  const { customer } = useContext(Ctx);
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); fetch(q(path, customer)).then(r => r.json()).then(setD).catch(() => setD({ error: true })); }, [path, customer, tick]);
  return d;
}

const Chip = ({ v }) => <span className={`chip c-${String(v).toLowerCase().replace(/[^a-z]/g, "")}`}>{v || "-"}</span>;
const Bar = ({ pct, warn }) => <span className="barwrap"><span className="bar"><i style={{ width: `${Math.min(pct, 100)}%` }} className={warn ? "warn" : ""} /></span><small>{Math.round(pct)}%</small></span>;
const Wait = ({ d }) => <p className="empty">{d?.error ? "Cannot reach the API. Start the backend on port 5000." : "Loading…"}</p>;
const Card = ({ title, right, children }) => <section className="card"><div className="cardhead"><h3>{title}</h3>{right}</div>{children}</section>;

function Grid({ rows, cols, name, actions, onRow, sel }) {
  const { internal } = useContext(Ctx);
  const [f, setF] = useState("");
  const [saved, setSaved] = useState(() => { try { return JSON.parse(localStorage.getItem("views:" + name) || "[]"); } catch { return []; } });
  const cs = cols.filter(c => internal || !c[3]);
  const shown = rows.filter(r => JSON.stringify(r).toLowerCase().includes(f.toLowerCase()));
  const save = () => { if (!f || saved.includes(f)) return; const n = [...saved, f]; setSaved(n); try { localStorage.setItem("views:" + name, JSON.stringify(n)); } catch {} };
  const exportCsv = () => {
    const body = [cs.map(c => c[1]), ...shown.map(r => cs.map(c => `"${String(r[c[0]] ?? "").replace(/"/g, '""')}"`))].map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = `${name}.csv`; a.click();
  };
  return (<>
    <div className="toolbar">
      <input placeholder="Filter rows" value={f} onChange={e => setF(e.target.value)} />
      <button className="btn ghost" onClick={save} disabled={!f}>Save view</button>
      {saved.map(s => <button key={s} className="pill" onClick={() => setF(s)}>{s}</button>)}
      <span className="grow" /><button className="btn ghost" onClick={exportCsv}>Export CSV</button>
    </div>
    <div className="tablewrap"><table><thead><tr>{cs.map(c => <th key={c[0]}>{c[1]}</th>)}{actions && <th />}</tr></thead>
      <tbody>{shown.length === 0 && <tr><td colSpan={cs.length + 1} className="empty">No records match.</td></tr>}
        {shown.map(r => <tr key={r.id} className={`${onRow ? "click" : ""} ${sel === r.id ? "on" : ""}`} onClick={() => onRow && onRow(r)}>
          {cs.map(c => <td key={c[0]}>{c[2] === "chip" ? <Chip v={r[c[0]]} /> : c[2] === "pct" ? <Bar pct={r[c[0]]} warn={r[c[0]] < 90} /> : (r[c[0]] === "" || r[c[0]] == null ? "-" : r[c[0]])}</td>)}
          {actions && <td className="act">{actions(r)}</td>}</tr>)}</tbody></table></div></>);
}

function T({ t, cols, tick, ...p }) {
  const d = useGet(`/t/${t}`, tick);
  if (!d || d.error) return <Wait d={d} />;
  const rows = p.filter ? d.filter(p.filter) : d;
  return <Grid rows={rows} cols={cols} name={t} {...p} />;
}

function Form({ table, fields, onDone, button = "Submit" }) {
  const { customer, customers } = useContext(Ctx);
  const [v, setV] = useState({ warranty: "In warranty", severity: "Medium" });
  const [err, setErr] = useState("");
  const set = (k, x) => setV(s => ({ ...s, [k]: x }));
  const go = async e => {
    e.preventDefault();
    const r = await post(table, { customer: customer || v.customer || customers[0], ...v });
    if (!r.ok) return setErr((await r.json()).error);
    setErr(""); setV({ warranty: "In warranty", severity: "Medium" }); onDone();
  };
  return (<form className="form" onSubmit={go}>
    {!customer && <select value={v.customer || customers[0] || ""} onChange={e => set("customer", e.target.value)}>{customers.map(c => <option key={c}>{c}</option>)}</select>}
    {fields.map(([k, l, opts]) => opts
      ? <select key={k} value={v[k] || opts[0]} onChange={e => set(k, e.target.value)}>{opts.map(o => <option key={o}>{o}</option>)}</select>
      : <input key={k} placeholder={l} value={v[k] || ""} onChange={e => set(k, e.target.value)} />)}
    <button className="btn">{button}</button>{err && <p className="err">{err}</p>}</form>);
}

function Tabs({ tabs }) {
  const [i, setI] = useState(0);
  return (<><div className="tabs">{tabs.map(([l], n) => <button key={l} className={n === i ? "on" : ""} onClick={() => setI(n)}>{l}</button>)}</div>{tabs[i][1]()}</>);
}

function LineChart({ data, series }) {
  const W = 560, Hh = 200, p = 32, lo = 60, hi = 100, x = i => p + i * (W - 2 * p) / (data.length - 1), y = v => Hh - p - (v - lo) * (Hh - 2 * p) / (hi - lo);
  return (<svg viewBox={`0 0 ${W} ${Hh}`} className="chart">
    {[60, 70, 80, 90, 100].map(g => <g key={g}><line x1={p} x2={W - p} y1={y(g)} y2={y(g)} className="grid" /><text x={4} y={y(g) + 4}>{g}</text></g>)}
    {data.map((d, i) => <text key={d.month} x={x(i)} y={Hh - 8} textAnchor="middle">{d.month}</text>)}
    {series.map(([k, label, col]) => <g key={k}><polyline fill="none" stroke={col} strokeWidth="2.5" points={data.map((d, i) => `${x(i)},${y(d[k])}`).join(" ")} />
      {data.map((d, i) => <circle key={i} cx={x(i)} cy={y(d[k])} r="3" fill={col} />)}</g>)}
    {series.map(([k, label, col], i) => <g key={k}><rect x={p + i * 150} y={4} width="10" height="10" fill={col} rx="2" /><text x={p + i * 150 + 14} y={13}>{label}</text></g>)}</svg>);
}

function SPC() {
  const d = useGet("/spc");
  if (!d || d.error) return <Wait d={d} />;
  if (!d.points.length) return <p className="empty">No SPC data for this view.</p>;
  const W = 640, Hh = 240, p = 34, lo = d.lsl - 4, hi = d.usl + 4, x = i => p + i * (W - 2 * p) / (d.points.length - 1), y = v => Hh - p - (v - lo) * (Hh - 2 * p) / (hi - lo);
  const L = (v, c, dash, t) => <g><line x1={p} x2={W - p} y1={y(v)} y2={y(v)} stroke={c} strokeDasharray={dash} /><text x={W - p + 3} y={y(v) + 4} fill={c}>{t}</text></g>;
  return (<>
    <div className="kpis small"><div className="kpi"><b>{d.cp.toFixed(2)}</b><span>Cp</span></div><div className="kpi"><b>{d.cpk.toFixed(2)}</b><span>Cpk</span></div>
      <div className="kpi"><b>{d.ooc.length}</b><span>Out-of-control points</span></div><div className="kpi"><b>{d.mean.toFixed(1)}</b><span>Mean</span></div></div>
    <svg viewBox={`0 0 ${W + 30} ${Hh}`} className="chart">{L(d.usl, "#c8453b", "5 4", "USL")}{L(d.lsl, "#c8453b", "5 4", "LSL")}{L(d.ucl, "#d99a1b", "3 3", "UCL")}{L(d.lcl, "#d99a1b", "3 3", "LCL")}{L(d.mean, "#2f6fed", "", "Mean")}
      <polyline fill="none" stroke="#1b2631" strokeWidth="1.6" points={d.points.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
      {d.points.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={d.ooc.includes(i) ? 5 : 2.5} fill={d.ooc.includes(i) ? "#c8453b" : "#1b2631"} />)}</svg>
    <p className="hint">{d.name}: control chart with out-of-control alert (red point).</p></>);
}

function Overview() {
  const d = useGet("/summary");
  const [hide, setHide] = useState({});
  if (!d || d.error) return <Wait d={d} />;
  const k = d.kpis, total = Object.values(d.health).reduce((a, b) => a + b, 0) || 1;
  const kp = [["Active programs", k.programs], ["Output vs plan", k.output_vs_plan + "%"], ["Average yield", k.yield + "%"], ["Open NCRs", k.open_ncr], ["Open RMAs", k.open_rma], ["On-time POs", k.on_time_po + "%"]];
  const W = [["kpi", "KPI tiles"], ["health", "Portfolio health"], ["alerts", "Alerts"], ["risk", "Predictive insights"], ["trend", "Trends"]];
  return (<>
    <div className="widgets">Customize dashboard: {W.map(([key, l]) => <label key={key}><input type="checkbox" checked={!hide[key]} onChange={() => setHide({ ...hide, [key]: !hide[key] })} />{l}</label>)}</div>
    {!hide.kpi && <div className="kpis">{kp.map(([l, v]) => <div className="kpi" key={l}><b>{v}</b><span>{l}</span></div>)}</div>}
    <div className="two">
      {!hide.health && <Card title="Portfolio health"><div className="stack">{Object.entries(d.health).map(([h, n]) => n > 0 && <i key={h} className={`h-${h}`} style={{ flex: n }}>{n}</i>)}</div>
        <div className="legend">{Object.entries(d.health).map(([h, n]) => <span key={h}><i className={`dot h-${h}`} />{h}: {n} of {total}</span>)}</div></Card>}
      {!hide.risk && <Card title="Predictive insights">{d.risks.length === 0 ? <p className="empty">No risks flagged.</p> :
        <ul className="list">{d.risks.map((r, i) => <li key={i}><Chip v={r.kind} />{r.text}</li>)}</ul>}</Card>}
    </div>
    {!hide.trend && <Card title="Delivery, yield and capacity trends"><LineChart data={d.trend} series={[["otd", "On-time delivery %", "#2f6fed"], ["yield", "Yield %", "#2e8b57"], ["capacity", "Capacity use %", "#d99a1b"]]} /></Card>}
    {!hide.alerts && <Card title={`Notifications and alerts (${d.alerts.length})`}><ul className="list">{d.alerts.map((a, i) => <li key={i}><i className={`dot h-${a.level}`} /><b>{a.type}</b>{a.text}</li>)}</ul></Card>}</>);
}

function Programs() {
  const [sel, setSel] = useState(null);
  return (<Tabs tabs={[
    ["Portfolio and milestones", () => (<>
      <T t="programs" onRow={r => setSel(r)} sel={sel?.id} cols={[["name", "Program"], ["customer", "Customer"], ["stage", "Stage"], ["health", "Health", "chip"], ["owner", "Owner"], ["site", "Site"], ["progress", "Progress", "pct"], ["due", "Due"]]} />
      <Card title={sel ? `${sel.name}: planned vs actual` : "Milestones"}>{!sel ? <p className="hint">Select a program above to see its milestones, dependencies and delay reasons.</p> :
        <T t="milestones" filter={m => m.program === sel.name} cols={[["name", "Milestone"], ["planned", "Planned"], ["actual", "Actual"], ["status", "Status", "chip"], ["reason", "Delay reason"]]} />}</Card></>)],
    ["Work orders", () => <T t="workorders" cols={[["wo", "Work order"], ["program", "Program"], ["stage", "Build stage"], ["line", "Line"], ["progress", "Progress", "pct"], ["throughput", "Throughput"], ["cycle_time", "Cycle time"], ["bottleneck", "Bottleneck"]]} />],
    ["Stage gates", () => <T t="gates" cols={[["program", "Program"], ["gate", "Gate"], ["status", "Status", "chip"], ["checklist", "Checklist"], ["approver", "Approver"]]} />],
    ["Engineering artifacts", () => (<><T t="artifacts" cols={[["type", "Type", "chip"], ["name", "Artifact"], ["rev", "Rev"], ["program", "Program"], ["status", "Status", "chip"], ["impact", "ECO impact"], ["updated", "Updated"]]} />
      <BomView /></>)],
    ["Evidence repository", () => <T t="evidence" cols={[["kind", "Type", "chip"], ["name", "Evidence"], ["program", "Program"], ["status", "Status", "chip"], ["date", "Date"]]} />],
  ]} />);
}

function BomView() {
  const d = useGet("/bom");
  return <Card title="Interactive BOM with availability signals">{!d || d.error ? <Wait d={d} /> :
    <Grid rows={d} name="bom" cols={[["program", "Program"], ["item", "Item"], ["description", "Description"], ["rev", "Rev"], ["need", "Required"], ["available", "Available"], ["signal", "Signal", "chip"], ["supplier", "Supplier"]]} />}</Card>;
}

function Production() {
  const d = useGet("/t/defects"), max = d && !d.error ? Math.max(...d.map(x => x.count), 1) : 1;
  return (<Tabs tabs={[
    ["Line dashboard", () => (<><T t="lines" cols={[["name", "Line"], ["site", "Site"], ["program", "Program"], ["shift", "Shift", "", true], ["wip", "WIP"], ["output", "Output"], ["plan", "Plan"], ["yield", "Yield %"], ["rework", "Rework", "", true]]} />
      <Card title="Defect Pareto: AOI, X-ray and visual inspection">{!d || d.error ? <Wait d={d} /> : [...d].sort((a, b) => b.count - a.count).map(x =>
        <div className="pareto" key={x.id}><span>{x.mode} <small>{x.station}</small></span><Bar pct={100 * x.count / max} /><b>{x.count}</b></div>)}</Card></>)],
    ["Capacity and transfers", () => <T t="capacity" cols={[["site", "Site"], ["line", "Line"], ["utilization", "Utilization", "pct"], ["changeovers", "Changeovers"], ["bottleneck", "Constraint"], ["transfer", "Transfer status"]]} />],
  ]} />);
}

function Quality() {
  const [tick, setTick] = useState(0), bump = () => setTick(x => x + 1), { internal } = useContext(Ctx);
  return (<Tabs tabs={[
    ["NCR and CAPA", () => (<><Card title="Log an NCR"><Form table="ncrs" button="Log NCR" onDone={bump} fields={[["title", "Issue title"], ["program", "Program"], ["severity", "Severity", ["Medium", "High", "Low"]]]} /></Card>
      <T t="ncrs" tick={tick} actions={r => internal && r.status !== "Closed" && <button className="btn sm" onClick={async () => { await patch("ncrs", r.id, { status: "Closed" }); bump(); }}>Verify and close</button>}
        cols={[["title", "Issue"], ["program", "Program"], ["severity", "Severity", "chip"], ["status", "Status", "chip"], ["rca", "RCA"], ["capa", "CAPA / 8D"], ["owner", "Owner"], ["opened", "Opened"]]} /></>)],
    ["SPC analytics", () => <Card title="Statistical process control"><SPC /></Card>],
    ["Certifications", () => internal ? <T t="certs" cols={[["name", "Certification"], ["scope", "Scope"], ["expiry", "Expiry"], ["pack", "Compliance pack"]]} /> : <p className="hint">Certification library is available in the internal view.</p>],
    ["Audits and calibration", () => internal ? <T t="audits" cols={[["name", "Audit"], ["type", "Type"], ["date", "Date"], ["findings", "Findings"], ["closed", "Closed"], ["status", "Status", "chip"]]} /> : <p className="hint">Audit management is available in the internal view.</p>],
  ]} />);
}

function Supply() {
  const [tick, setTick] = useState(0), bump = () => setTick(x => x + 1);
  return (<Tabs tabs={[
    ["PO and suppliers", () => <T t="pos" cols={[["po", "PO"], ["supplier", "Supplier"], ["item", "Item"], ["qty", "Qty"], ["status", "Status", "chip"], ["eta", "ETA"], ["score", "Supplier score", "pct"]]} />],
    ["Inventory", () => <T t="inventory" cols={[["item", "Item"], ["location", "Location / bin"], ["onhand", "On hand"], ["allocated", "Allocated"], ["min", "Min"], ["max", "Max"], ["lifecycle", "Lifecycle", "chip"]]} />],
    ["Logistics", () => <T t="shipments" cols={[["shipment", "Shipment"], ["po", "PO"], ["carrier", "Carrier"], ["milestone", "Milestone"], ["customs", "Customs"], ["eta", "ETA"], ["exception", "Exception"]]} />],
    ["Obsolescence", () => <T t="inventory" filter={r => r.lifecycle !== "Active"} cols={[["item", "Item"], ["lifecycle", "Lifecycle", "chip"], ["onhand", "On hand"], ["alternate", "Alternate / redesign"]]} />],
    ["Forecast", () => (<><Card title="Upload customer forecast"><Form table="forecasts" button="Upload forecast" onDone={bump} fields={[["item", "Item"], ["month", "Month"], ["qty", "Quantity"]]} /></Card>
      <T t="forecasts" tick={tick} cols={[["customer", "Customer"], ["item", "Item"], ["month", "Month"], ["qty", "Forecast qty"], ["mrp_commit", "MRP commitment", "chip"], ["accuracy", "Accuracy"]]} /></>)],
  ]} />);
}

function AfterSales() {
  const [tick, setTick] = useState(0), bump = () => setTick(x => x + 1), { internal } = useContext(Ctx);
  return (<Tabs tabs={[
    ["RMA intake", () => (<><Card title="Raise an RMA"><Form table="rmas" button="Submit RMA" onDone={bump} fields={[["product", "Product"], ["reason", "Reason code / description"], ["warranty", "Warranty", ["In warranty", "Out of warranty"]]]} /></Card>
      <T t="rmas" tick={tick} cols={[["rma", "RMA"], ["customer", "Customer"], ["product", "Product"], ["reason", "Reason"], ["status", "Status", "chip"], ["warranty", "Warranty"], ["created", "Created"]]} /></>)],
    ["Repairs", () => <T t="repairs" cols={[["rma", "RMA"], ["diagnostics", "Diagnostics"], ["quote", "Quote"], ["approval", "Approval"], ["action", "Repair action"], ["final_test", "Final test", "chip"], ["outbound", "Outbound"]]} />],
    ["Warranty", () => <T t="warranty" tick={tick} actions={r => internal && r.status === "Under review" && <button className="btn sm" onClick={async () => { await patch("warranty", r.id, { status: "Approved" }); bump(); }}>Approve claim</button>}
      cols={[["claim", "Claim"], ["product", "Product"], ["coverage", "Coverage"], ["status", "Status", "chip"], ["amount", "Amount (USD)"]]} />],
    ["Spare parts", () => (<><Card title="Order a spare part"><Form table="spares" button="Place order" onDone={bump} fields={[["part", "Part"], ["stock", "Quantity"]]} /></Card>
      <T t="spares" tick={tick} cols={[["part", "Part"], ["stock", "Stock / qty"], ["order_status", "Order", "chip"], ["delivery", "Delivery"], ["crossref", "Cross-reference"]]} /></>)],
    ["EOL support", () => <T t="eol" cols={[["notice", "Notice"], ["item", "Item"], ["ltb_qty", "LTB qty"], ["last_buy", "Last buy date"], ["storage", "Storage / consignment"], ["migration", "Redesign / migration"]]} />],
  ]} />);
}

function Collab() {
  const [tick, setTick] = useState(0), bump = () => setTick(x => x + 1), { internal } = useContext(Ctx);
  return (<Tabs tabs={[
    ["Project threads", () => (<><Card title="Post to a project thread"><Form table="threads" button="Post" onDone={bump} fields={[["project", "Project"], ["message", "Message"]]} /></Card>
      <T t="threads" tick={tick} cols={[["project", "Project"], ["author", "From"], ["message", "Message"], ["date", "Date"]]} /></>)],
    ["Documents", () => <T t="documents" tick={tick} actions={r => internal && r.status !== "Approved" && <button className="btn sm" onClick={async () => { await patch("documents", r.id, { status: "Approved" }); bump(); }}>Approve</button>}
      cols={[["name", "Document"], ["version", "Version"], ["status", "Status", "chip"], ["baseline", "Baseline"], ["viewer", "Viewer"], ["program", "Program"], ["updated", "Updated"]]} />],
    ["Knowledge base", () => <T t="kb" cols={[["title", "Article"], ["category", "Category", "chip"], ["summary", "Summary"]]} />],
  ]} />);
}

function Reports() {
  const { customer } = useContext(Ctx);
  const B = [["audit", "Audit and compliance bundle"], ["evidence", "Project evidence pack"], ["release", "Release-ready document set"]];
  return (<><Card title="Bulk download packages"><div className="bundles">{B.map(([k, l]) => <a key={k} className="btn" href={q(`/bundle/${k}`, customer)}>{l}</a>)}</div></Card>
    <Card title="Scheduled exports and shareable links"><T t="reports" cols={[["name", "Report"], ["format", "Format"], ["schedule", "Schedule"], ["link", "Shareable link"]]} /></Card></>);
}

function Database() {
  const info = useGet("/db/info"), [sql, setSql] = useState("SELECT * FROM programs LIMIT 10"), [res, setRes] = useState(null);
  const run = async s => {
    setSql(s); const r = await fetch("/api/db/query", { method: "POST", headers: H, body: JSON.stringify({ sql: s }) }); setRes(await r.json());
  };
  useEffect(() => { run("SELECT * FROM programs LIMIT 10"); }, []);
  if (!info || info.error) return <Wait d={info} />;
  return (<>
    <Card title="Database connection"><div className="dbinfo"><span className="ok"><i className="dot h-Green" />Connected</span>
      <span>Engine: SQLite {info.sqlite_version}</span><span>File: {info.file} ({info.size_kb} KB)</span><span className="path">{info.path}</span></div></Card>
    <div className="dbgrid">
      <Card title={`Tables (${info.tables.length})`}><ul className="tlist">{info.tables.map(t => <li key={t.name}><button onClick={() => run(`SELECT * FROM ${t.name} LIMIT 50`)}>{t.name}<small>{t.rows}</small></button></li>)}</ul></Card>
      <Card title="SQL console (read-only)"><textarea value={sql} onChange={e => setSql(e.target.value)} rows={3} />
        <button className="btn" onClick={() => run(sql)}>Run query</button>
        {res?.error && <p className="err">{res.error}</p>}
        {res?.columns && <div className="tablewrap"><table><thead><tr>{res.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{res.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{String(v ?? "")}</td>)}</tr>)}</tbody></table></div>}</Card></div></>);
}

const NAV = [["overview", "Overview", Overview], ["programs", "Programs", Programs], ["production", "Production", Production], ["quality", "Quality", Quality],
  ["supply", "Supply chain", Supply], ["aftersales", "After-sales", AfterSales], ["collab", "Collaboration", Collab], ["reports", "Reports", Reports], ["database", "Database", Database]];

export default function App() {
  const [tab, setTab] = useState("overview"), [customer, setCustomer] = useState(""), [customers, setCustomers] = useState([]);
  const [s, setS] = useState(""), [hits, setHits] = useState([]), [bell, setBell] = useState(false), [al, setAl] = useState([]);
  useEffect(() => { fetch("/api/customers").then(r => r.json()).then(setCustomers).catch(() => {}); }, []);
  useEffect(() => { fetch(q("/summary", customer)).then(r => r.json()).then(d => setAl(d.alerts || [])).catch(() => {}); }, [customer, tab]);
  useEffect(() => {
    if (s.length < 2) return setHits([]);
    const t = setTimeout(() => fetch(q(`/search?q=${encodeURIComponent(s)}`, customer)).then(r => r.json()).then(setHits), 200);
    return () => clearTimeout(t);
  }, [s, customer]);
  const go = t => { setTab(t); setS(""); setBell(false); };
  const View = NAV.find(n => n[0] === tab)[2], internal = !customer;
  return (<Ctx.Provider value={{ customer, customers, internal }}>
    <div className="app">
      <aside><div className="brand"><span className="logo">F</span><div><b>FactoryIQ</b><small>Manufacturing Excellence Portal</small></div></div>
        <nav>{NAV.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)}>{l}</button>)}</nav>
        <div className="foot">Nexgile x FactoryIQ</div></aside>
      <div className="content">
        <header>
          <div className="search"><input placeholder="Search programs, NCRs, POs, RMAs, documents" value={s} onChange={e => setS(e.target.value)} />
            {s.length > 1 && <ul>{hits.length === 0 ? <li className="none">No matches</li> : hits.map((h, i) => <li key={i} onClick={() => go(h.tab)}><Chip v={h.kind} />{h.text}</li>)}</ul>}</div>
          <span className="grow" />
          <div className="bellwrap"><button className="bell" onClick={() => setBell(!bell)}>Alerts <b>{al.length}</b></button>
            {bell && <div className="drop">{al.length === 0 ? <p className="empty">All clear.</p> : al.slice(0, 8).map((a, i) => <p key={i}><i className={`dot h-${a.level}`} /><b>{a.type}</b> {a.text}</p>)}</div>}</div>
          <select className="viewas" value={customer} onChange={e => setCustomer(e.target.value)}>
            <option value="">Internal team (all customers)</option>{customers.map(c => <option key={c} value={c}>Customer: {c}</option>)}</select>
        </header>
        <main><div className="title"><h1>{NAV.find(n => n[0] === tab)[1]}</h1><span className={`scope ${internal ? "int" : ""}`}>{internal ? "Internal view: all customers" : `Customer view: ${customer} only`}</span></div>
          <View key={tab + customer} /></main>
      </div></div></Ctx.Provider>);
}
