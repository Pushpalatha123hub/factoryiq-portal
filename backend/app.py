"""FactoryIQ portal API: Flask + SQLite (portal.db is created and seeded on first run)."""
import csv, io, os, random, sqlite3, statistics, zipfile
from datetime import date, timedelta
from pathlib import Path
from flask import Flask, jsonify, request, send_file, abort
from flask_cors import CORS

DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "portal.db")
app = Flask(__name__)
CORS(app)
D = lambda n: (date.today() + timedelta(days=n)).isoformat()
A, M, V = "Acme Aerospace", "Medira Devices", "Voltra Mobility"
rnd = random.Random(3)
spc = [round(rnd.gauss(100, 2.2), 2) for _ in range(30)]
spc[22] = 108.9  # out-of-control point for the demo

# table: ("col,col:i,col:f", rows). ":i" integer, ":f" real, "d:N" = today+N days
SPEC = {
 "programs": ("name,customer,stage,health,owner,site,progress:i,due", [
  ("Avionics Display Unit",A,"NPI","Yellow","R. Nair","Pune",62,"d:75"),("Flight Data Recorder",A,"Production","Green","S. Iyer","Chennai",88,"d:30"),
  ("Infusion Pump Controller",M,"Production","Green","P. Mehta","Pune",94,"d:20"),("Patient Monitor Board",M,"R&D","Red","A. Khan","Bengaluru",35,"d:120"),
  ("EV Battery Management",V,"NPI","Yellow","L. Fernandes","Chennai",55,"d:90"),("Charger Power Module",V,"Production","Green","T. Rao","Pune",79,"d:45")]),
 "milestones": ("program,customer,name,planned,actual,status,reason", [
  ("Avionics Display Unit",A,"Design review","d:-40","d:-38","Done",""),("Avionics Display Unit",A,"Prototype build","d:-10","","Delayed","Late PCB fab"),
  ("Avionics Display Unit",A,"Qualification","d:30","","On track",""),("Avionics Display Unit",A,"Production release","d:75","","On track",""),
  ("Patient Monitor Board",M,"Requirements freeze","d:-30","","Delayed","Customer spec change"),("Patient Monitor Board",M,"Prototype","d:40","","On track",""),
  ("EV Battery Management",V,"FAI","d:15","","On track",""),("EV Battery Management",V,"PPAP submission","d:50","","Delayed","Gauge R&R pending"),
  ("Flight Data Recorder",A,"Ramp to 500/wk","d:10","","On track",""),("Infusion Pump Controller",M,"Lot release","d:5","","On track",""),
  ("Charger Power Module",V,"Capacity expansion","d:25","","On track","")]),
 "workorders": ("wo,program,customer,stage,line,progress:i,throughput:i,cycle_time,bottleneck", [
  ("WO-1001","Flight Data Recorder",A,"SMT","SMT Line 1",82,410,"42s","Reflow oven"),("WO-1002","Infusion Pump Controller",M,"SMT","SMT Line 2",95,520,"38s","-"),
  ("WO-1003","Flight Data Recorder",A,"Assembly","Assembly 1",60,180,"95s","Manual torque"),("WO-1004","Charger Power Module",V,"Assembly","Assembly 2",71,300,"70s","-"),
  ("WO-1005","Charger Power Module",V,"Test","Test Cell 1",45,290,"120s","Test fixture")]),
 "gates": ("program,customer,gate,status,checklist,approver", [
  ("Avionics Display Unit",A,"Design review","Passed","12/12","K. Menon"),("Avionics Display Unit",A,"Prototype iteration","In progress","7/10","R. Nair"),
  ("Avionics Display Unit",A,"Qualification","Pending","0/14","-"),("Patient Monitor Board",M,"Requirements traceability","In progress","9/15","A. Khan"),
  ("EV Battery Management",V,"FAI / PPAP readiness","In progress","6/12","L. Fernandes")]),
 "artifacts": ("type,name,rev,program,customer,status,impact,updated", [
  ("BOM","ADU main board BOM","C","Avionics Display Unit",A,"Released","-","d:-12"),("ECO","ECO-214 Replace connector","B","Avionics Display Unit",A,"In review","Cost +2%, no form-fit change","d:-3"),
  ("Drawing","Enclosure drawing","D","Flight Data Recorder",A,"Released","-","d:-30"),("Spec","Pump controller spec","F","Infusion Pump Controller",M,"Released","-","d:-45"),
  ("ECO","ECO-221 Update firmware header","A","EV Battery Management",V,"Open","Re-test needed","d:-1")]),
 "evidence": ("kind,name,program,customer,status,date", [
  ("Test result","Thermal cycling report","Flight Data Recorder",A,"Approved","d:-9"),("FAI","FAI report lot 1","EV Battery Management",V,"In review","d:-4"),
  ("PPAP","PPAP level 3 package","EV Battery Management",V,"Draft","d:-2"),("Photo","Prototype board photos","Avionics Display Unit",A,"Approved","d:-11"),
  ("Sign-off","Design sign-off","Infusion Pump Controller",M,"Signed","d:-40")]),
 "bom": ("program,customer,item,description,need:i,rev,supplier", [
  ("Avionics Display Unit",A,"MCU STM32","Main controller",1500,"C","Arrow Electronics"),("Avionics Display Unit",A,"Legacy FPGA","Graphics FPGA",100,"C","Avnet"),
  ("Infusion Pump Controller",M,"Capacitor 10uF","Filter capacitor",500,"F","Mouser"),("Charger Power Module",V,"Power MOSFET","Switch",1200,"A","Avnet")]),
 "lines": ("name,site,customer,program,wip:i,output:i,plan:i,yield:f,rework:i,shift", [
  ("SMT Line 1","Pune",A,"Flight Data Recorder",120,410,450,97.2,8,"A"),("SMT Line 2","Pune",M,"Infusion Pump Controller",95,520,520,98.6,4,"A"),
  ("Assembly 1","Chennai",A,"Flight Data Recorder",60,180,210,95.1,12,"B"),("Assembly 2","Chennai",V,"Charger Power Module",75,300,320,96.4,9,"B"),
  ("Test Cell 1","Pune",V,"Charger Power Module",40,290,320,93.8,15,"C")]),
 "defects": ("mode,station,customer,count:i", [("Solder bridge","AOI",A,34),("Missing component","AOI",M,21),("Tombstone","AOI",V,15),
  ("Void in joint","X-ray",A,12),("Scratch","Visual",V,9),("Misalignment","Visual",M,6)]),
 "capacity": ("site,line,customer,utilization:i,changeovers:i,bottleneck,transfer", [
  ("Pune","SMT Line 1",A,92,3,"Reflow oven","-"),("Pune","SMT Line 2",M,78,2,"-","-"),("Chennai","Assembly 1",A,85,4,"Manual torque","Transfer to Pune: planned"),
  ("Chennai","Assembly 2",V,88,2,"-","-"),("Pune","Test Cell 1",V,97,5,"Test fixture","Transfer from Chennai: in progress")]),
 "ncrs": ("title,customer,program,severity,status,owner,opened,rca,capa", [
  ("Solder bridge on U7",A,"Flight Data Recorder","High","RCA","Quality Eng","d:-6","5-Why in progress","CAPA-101"),
  ("Connector pin bent",M,"Infusion Pump Controller","Medium","Containment","Line QA","d:-3","Fishbone drafted","CAPA-102"),
  ("Supplier lot out of spec",V,"Charger Power Module","High","Open","SQE","d:-1","-","-"),
  ("Label mismatch",A,"Avionics Display Unit","Low","Closed","Line QA","d:-20","5-Why done","CAPA-099 (8D, verified)")]),
 "certs": ("name,scope,expiry,pack", [("ISO 9001","Quality management","d:210","v3, metadata complete"),("IATF 16949","Automotive","d:45","v2"),
  ("AS9100","Aerospace","d:300","v4"),("ISO 13485","Medical devices","d:70","v2"),("NADCAP","Special processes","d:12","v1")]),
 "audits": ("name,type,date,findings:i,closed:i,status", [("IATF surveillance audit","External","d:45",3,1,"Scheduled"),
  ("Supplier audit: Mouser","Supplier","d:-10",4,4,"Closed"),("Internal process audit","Internal","d:-30",6,4,"Findings open"),
  ("Gauge R&R calibration check","Calibration","d:20",0,0,"Scheduled")]),
 "spc_points": ("characteristic,customer,value:f,usl:f,lsl:f", [("Solder paste height (um)",A,v,110.0,90.0) for v in spc]),
 "pos": ("po,supplier,item,customer,qty:i,status,eta,score:i", [("PO-7001","Arrow Electronics","MCU STM32",A,5000,"In transit","d:6",92),
  ("PO-7002","Mouser","Capacitor 10uF",M,20000,"Delayed","d:-3",78),("PO-7003","Avnet","Power MOSFET",V,8000,"Confirmed","d:14",88),
  ("PO-7004","Digi-Key","Display panel",A,900,"Customs","d:9",84)]),
 "inventory": ("item,location,customer,onhand:i,allocated:i,min:i,max:i,lifecycle,alternate", [
  ("MCU STM32","Pune / A-12",A,1800,1500,1000,6000,"Active","-"),("Capacitor 10uF","Pune / B-03",M,3000,2800,5000,25000,"NRND","Cap 22uF (approved)"),
  ("Power MOSFET","Chennai / C-07",V,2500,1200,1500,9000,"Active","-"),("Legacy FPGA","Pune / D-01",A,400,150,200,800,"EOL","FPGA-X2 (redesign)")]),
 "shipments": ("shipment,po,carrier,milestone,customs,eta,exception,customer", [
  ("SHP-501","PO-7001","DHL","In transit, Dubai hub","Cleared","d:6","-",A),("SHP-502","PO-7002","FedEx","Held at origin","Pending","d:-3","Supplier backlog",M),
  ("SHP-503","PO-7003","BlueDart","Booked","-","d:14","-",V),("SHP-504","PO-7004","DHL","At customs, Mumbai","In clearance","d:9","Customs document query",A)]),
 "forecasts": ("customer,item,month,qty:i,mrp_commit,accuracy", [(A,"MCU STM32","Jan",6000,"Committed","91%"),
  (M,"Capacitor 10uF","Jan",18000,"At risk","84%"),(V,"Power MOSFET","Feb",9000,"Committed","88%")]),
 "rmas": ("rma,customer,product,reason,status,created,warranty", [("RMA-3001",A,"Flight Data Recorder","No power","Diagnosing","d:-8","In warranty"),
  ("RMA-3002",M,"Infusion Pump Controller","Display flicker","Quote sent","d:-14","Out of warranty"),("RMA-3003",V,"Charger Power Module","Overheating","Repaired","d:-25","In warranty")]),
 "repairs": ("rma,customer,diagnostics,quote,approval,action,final_test,outbound", [
  ("RMA-3001",A,"Power rail short","Not required","Auto-approved","Replace regulator","Pending","-"),
  ("RMA-3002",M,"LCD cable fault","Rs 9,800","Awaiting customer","-","-","-"),("RMA-3003",V,"Thermal paste failure","Not required","Approved","Re-paste, replace fan","Passed","Shipped AWB 8841")]),
 "warranty": ("claim,customer,product,coverage,status,amount:i", [("WC-01",A,"Flight Data Recorder","In warranty","Under review",1800),
  ("WC-02",V,"Charger Power Module","In warranty","Approved",650),("WC-03",M,"Infusion Pump Controller","Expired","Rejected",0)]),
 "spares": ("part,customer,stock:i,order_status,delivery,crossref", [("PSU 24V module",A,14,"Delivered","d:-5","PSU-24B"),
  ("LCD cable",M,3,"Ordered","d:4","LCD-C2"),("Cooling fan",V,22,"In transit","d:2","FAN-80")]),
 "eol": ("notice,item,customer,ltb_qty:i,last_buy,storage,migration", [("EOL-01","Legacy FPGA",A,800,"d:60","Consignment, Pune","Redesign to FPGA-X2"),
  ("EOL-02","Capacitor 10uF",M,25000,"d:90","Bonded store","Cross-ref 22uF validated")]),
 "threads": ("project,customer,author,message,date", [("Avionics Display Unit",A,"R. Nair","PCB fab slipped by one week, revised plan attached.","d:-2"),
  ("Infusion Pump Controller",M,"Customer QA","Please share the lot 14 test results.","d:-1")]),
 "documents": ("name,version,status,baseline,program,customer,viewer,updated", [
  ("ADU schematic","v3","Approved","BL-2","Avionics Display Unit",A,"Schematic","d:-12"),("Enclosure 3D model","v5","In approval","BL-2","Flight Data Recorder",A,"3D CAD","d:-4"),
  ("Pump PCB Gerbers","v2","Draft","BL-1","Infusion Pump Controller",M,"Gerber","d:-2"),("Charger test procedure","v1","Approved","BL-1","Charger Power Module",V,"PDF","d:-20")]),
 "kb": ("title,category,summary", [("SMT process capability","Capabilities","Placement down to 01005, 8 zone reflow, AOI on every board."),
  ("In-circuit test procedure","Test procedures","Fixture setup, limits and retest rules."),("RMA how-to","Training","Raise an RMA, print the label and track repair status."),
  ("Escalation contacts and SLAs","Contacts","Quality: 4h response. Logistics: 8h. Service: next business day.")]),
 "reports": ("name,format,schedule,link", [("Weekly portfolio health","PDF","Mondays 08:00","/r/weekly-health"),("Quality trends","Excel","Monthly, 1st","/r/quality"),("On-time delivery","CSV","Daily 06:00","/r/otd")]),
 "trend": ("month,otd:i,yield:f,capacity:i", [("Jul",88,95.1,74),("Aug",90,95.8,78),("Sep",91,96.0,82),("Oct",93,96.4,84),("Nov",92,96.9,88),("Dec",95,97.2,90)]),
}
INTERNAL = {"certs", "audits"}
NEWEST = {"rmas", "threads", "ncrs", "forecasts", "spares", "warranty"}
REQUIRED = {"rmas": ["customer", "product", "reason"], "threads": ["project", "message"], "ncrs": ["title", "program", "severity"],
            "forecasts": ["item", "month", "qty"], "spares": ["part", "stock"]}

def conn(ro=False):
    c = sqlite3.connect(Path(DB).as_uri() + "?mode=ro" if ro else DB, uri=ro)
    c.row_factory = sqlite3.Row
    return c

def rows(sql, a=()):
    with conn() as c:
        return [dict(r) for r in c.execute(sql, a)]

def cols_of(t): return [r["name"] for r in rows(f"PRAGMA table_info({t})")]

def fetch_t(t, cu=""):
    if t in INTERNAL and cu: return []
    order = "id DESC" if t in NEWEST else "id"
    if cu and "customer" in cols_of(t):
        return rows(f"SELECT * FROM {t} WHERE customer=? ORDER BY {order}", (cu,))
    return rows(f"SELECT * FROM {t} ORDER BY {order}")

def init_db():
    if os.path.exists(DB): return
    c = sqlite3.connect(DB)
    for t, (cols, data) in SPEC.items():
        names, defs = [], []
        for col in cols.split(","):
            n, _, ty = col.partition(":"); names.append(n)
            defs.append(f"{n} {'INTEGER' if ty == 'i' else 'REAL' if ty == 'f' else 'TEXT'}")
        c.execute(f"CREATE TABLE {t}(id INTEGER PRIMARY KEY, {', '.join(defs)})")
        conv = lambda v: D(int(v[2:])) if isinstance(v, str) and v.startswith("d:") else v
        c.executemany(f"INSERT INTO {t}({','.join(names)}) VALUES({','.join('?' * len(names))})", [[conv(v) for v in r] for r in data])
    c.commit(); c.close()

def check(t):
    if t not in SPEC: abort(404)

@app.get("/api/customers")
def customers(): return jsonify(sorted({r["customer"] for r in rows("SELECT customer FROM programs")}))

@app.get("/api/t/<t>")
def get_t(t):
    check(t); return jsonify(fetch_t(t, request.args.get("customer", "")))

@app.post("/api/t/<t>")
def add_t(t):
    check(t); d = request.get_json() or {}
    miss = [k for k in REQUIRED.get(t, []) if not str(d.get(k, "")).strip()]
    if miss: return jsonify(error="Required: " + ", ".join(miss)), 400
    cols = [c for c in cols_of(t) if c != "id"]
    v = {c: d.get(c, "") for c in cols}
    n = rows(f"SELECT COUNT(*) n FROM {t}")[0]["n"]
    if t == "rmas": v.update(rma=f"RMA-{3001 + n}", status="Received", created=D(0))
    if t == "threads": v.update(date=D(0), author=d.get("author") or "You")
    if t == "ncrs": v.update(status="Open", opened=D(0), rca="-", capa="-", owner=v["owner"] or "Unassigned")
    if t == "forecasts": v.update(mrp_commit="Pending", accuracy="-")
    if t == "spares": v.update(order_status="Ordered", delivery=D(7), crossref="-")
    with conn() as c:
        c.execute(f"INSERT INTO {t}({','.join(cols)}) VALUES({','.join('?' * len(cols))})", [v[k] for k in cols])
    return jsonify(ok=True)

@app.patch("/api/t/<t>/<int:rid>")
def patch_t(t, rid):
    check(t); d = request.get_json() or {}; ok = [k for k in d if k in cols_of(t) and k != "id"]
    if not ok: return jsonify(error="nothing to update"), 400
    with conn() as c:
        c.execute(f"UPDATE {t} SET {','.join(k + '=?' for k in ok)} WHERE id=?", [d[k] for k in ok] + [rid])
    return jsonify(ok=True)

@app.get("/api/bom")
def bom():
    inv = {}
    for i in rows("SELECT * FROM inventory"): inv[i["item"]] = inv.get(i["item"], 0) + i["onhand"] - i["allocated"]
    out = fetch_t("bom", request.args.get("customer", ""))
    for b in out:
        b["available"] = inv.get(b["item"], 0); b["signal"] = "OK" if b["available"] >= b["need"] else "Short"
    return jsonify(out)

@app.get("/api/spc")
def spc_data():
    pts = fetch_t("spc_points", request.args.get("customer", ""))
    pts.sort(key=lambda r: r["id"])
    if len(pts) < 3: return jsonify({"points": []})
    v = [p["value"] for p in pts]; mean, sd = statistics.mean(v), statistics.stdev(v)
    usl, lsl = pts[0]["usl"], pts[0]["lsl"]; ucl, lcl = mean + 3 * sd, mean - 3 * sd
    return jsonify({"points": v, "mean": mean, "ucl": ucl, "lcl": lcl, "usl": usl, "lsl": lsl, "name": pts[0]["characteristic"],
                    "cp": (usl - lsl) / (6 * sd), "cpk": min(usl - mean, mean - lsl) / (3 * sd),
                    "ooc": [i for i, x in enumerate(v) if x > ucl or x < lcl]})

@app.get("/api/summary")
def summary():
    cu = request.args.get("customer", "")
    pr, ncr, rma, ln, po, inv, ms = (fetch_t(t, cu) for t in ("programs", "ncrs", "rmas", "lines", "pos", "inventory", "milestones"))
    alerts, risks = [], []
    for m in ms:
        if m["status"] == "Delayed":
            alerts.append({"type": "Delay", "text": f"{m['program']}: {m['name']} delayed ({m['reason']})", "level": "Red"})
            risks.append({"kind": "Delivery risk", "text": f"{m['program']} may miss its next gate", "level": "Red"})
    for n in ncr:
        if n["status"] != "Closed" and n["severity"] == "High":
            alerts.append({"type": "Quality", "text": f"High severity NCR: {n['title']}", "level": "Red"})
            risks.append({"kind": "Quality risk", "text": f"{n['program']}: defect trend rising", "level": "Yellow"})
    for p in po:
        if p["status"] == "Delayed":
            alerts.append({"type": "Shipment", "text": f"{p['po']} from {p['supplier']} is late", "level": "Yellow"})
            risks.append({"kind": "Supply disruption", "text": f"{p['item']} supply at risk (supplier score {p['score']})", "level": "Yellow"})
    for i in inv:
        if i["lifecycle"] in ("EOL", "NRND"):
            alerts.append({"type": "Obsolescence", "text": f"{i['item']} is {i['lifecycle']}: plan last-time buy", "level": "Yellow"})
    for c in fetch_t("certs", cu):
        if c["expiry"] < D(60): alerts.append({"type": "Cert expiry", "text": f"{c['name']} expires {c['expiry']}", "level": "Yellow"})
    for a in fetch_t("artifacts", cu):
        if a["type"] == "ECO" and a["status"] != "Released": alerts.append({"type": "ECO change", "text": f"{a['name']} awaiting approval", "level": "Yellow"})
    out, plan = sum(l["output"] for l in ln), sum(l["plan"] for l in ln)
    return jsonify({
        "kpis": {"programs": len(pr), "output_vs_plan": round(100 * out / plan, 1) if plan else 0,
                 "yield": round(sum(l["yield"] for l in ln) / len(ln), 1) if ln else 0, "open_ncr": sum(n["status"] != "Closed" for n in ncr),
                 "open_rma": sum(r["status"] != "Repaired" for r in rma), "on_time_po": round(100 * sum(p["status"] != "Delayed" for p in po) / len(po)) if po else 0},
        "health": {h: sum(p["health"] == h for p in pr) for h in ("Green", "Yellow", "Red")}, "alerts": alerts, "risks": risks,
        "trend": rows("SELECT * FROM trend ORDER BY id")})

@app.get("/api/search")
def search():
    q, cu, res = request.args.get("q", "").lower(), request.args.get("customer", ""), []
    for t, key, label, tab in (("programs", "name", "Program", "programs"), ("ncrs", "title", "NCR", "quality"), ("pos", "item", "PO", "supply"),
                               ("rmas", "product", "RMA", "aftersales"), ("documents", "name", "Document", "collab"), ("artifacts", "name", "Artifact", "programs")):
        res += [{"kind": label, "text": r[key], "tab": tab} for r in fetch_t(t, cu) if q in " ".join(map(str, r.values())).lower()]
    return jsonify(res[:12])

@app.get("/api/bundle/<kind>")
def bundle(kind):
    sets = {"audit": ["certs", "audits", "ncrs"], "evidence": ["evidence", "spc_points", "artifacts"], "release": ["documents", "artifacts", "bom"]}
    if kind not in sets: abort(404)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for t in sets[kind]:
            data = fetch_t(t, request.args.get("customer", "")); s = io.StringIO()
            if data:
                w = csv.DictWriter(s, fieldnames=data[0].keys()); w.writeheader(); w.writerows(data)
            z.writestr(f"{t}.csv", s.getvalue())
    buf.seek(0)
    return send_file(buf, mimetype="application/zip", as_attachment=True, download_name=f"{kind}-bundle.zip")

@app.get("/api/db/info")
def db_info():
    with conn(True) as c:
        tabs = [{"name": r[0], "rows": c.execute(f"SELECT COUNT(*) FROM {r[0]}").fetchone()[0]}
                for r in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    return jsonify({"connected": True, "file": "portal.db", "path": DB, "size_kb": round(os.path.getsize(DB) / 1024, 1),
                    "sqlite_version": sqlite3.sqlite_version, "tables": tabs})

@app.post("/api/db/query")
def db_query():
    sql = ((request.get_json() or {}).get("sql", "")).strip().rstrip(";")
    if not sql.lower().startswith(("select", "with")) or ";" in sql:
        return jsonify(error="Only a single read-only SELECT query is allowed here."), 400
    try:
        with conn(True) as c:
            cur = c.execute(sql); cols = [d[0] for d in cur.description]
            return jsonify({"columns": cols, "rows": [list(r) for r in cur.fetchmany(200)]})
    except sqlite3.Error as e:
        return jsonify(error=str(e)), 400

init_db()
if __name__ == "__main__":
    app.run(port=5000, debug=True)
