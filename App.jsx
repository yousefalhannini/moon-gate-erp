import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "./supabaseClient";
import {
  LayoutDashboard, Boxes, Truck, Users, Building2, FileBarChart2,
  Plus, Trash2, Pencil, X, Search, Ship, Plane, ArrowDownCircle, ArrowUpCircle,
  Wallet, ChevronRight, AlertTriangle, CheckCircle2, Clock, Package, Printer
} from "lucide-react";

/* ================= design tokens =================
   ink navy   #0F1B2D   sidebar / headers
   steel      #2C4A63   secondary panels
   brass      #B8842E   accent / "stamp" ink
   paper      #F5F2EA   background
   text       #1B2431
   muted      #7C8794
   ok         #3F7A5C   paid / delivered
   warn       #B8842E   pending
   danger     #B14432   overdue
=================================================== */

const CUR = ["JOD", "USD", "RMB"];
const CUR_SYMBOL = { JOD: "د.أ", USD: "$", RMB: "¥" };
const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; const v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16); }));
const todayISO = () => new Date().toISOString().slice(0, 10);

function fmt(n) {
  const v = Number(n) || 0;
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/* ---------- key case helpers (JS camelCase <-> Postgres snake_case) ---------- */
function toSnake(obj) {
  const out = {};
  for (const k in obj) {
    if (obj[k] === undefined) continue;
    const snake = k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
    out[snake] = obj[k] === "" ? null : obj[k];
  }
  return out;
}
function toCamel(obj) {
  const out = {};
  for (const k in obj) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = obj[k];
  }
  return out;
}

/* ---------- storage helpers (Supabase — قاعدة بيانات حقيقية مشتركة) ----------
   يحافظ على نفس واجهة [data, setData] القديمة، لكنه بالخلفية يزامن كل تغيير
   مع جدول Postgres حقيقي، ويشترك فيه كل من يسجّل دخول للنظام. */
function useCollection(table, initial = []) {
  const [data, setDataState] = useState(initial);
  const [loaded, setLoaded] = useState(false);

  async function fetchAll() {
    const { data: rows, error } = await supabase.from(table).select("*").order("created_at", { ascending: true });
    if (!error) setDataState((rows || []).map(toCamel));
    else console.error(`تعذر تحميل جدول ${table}:`, error.message);
    setLoaded(true);
  }

  useEffect(() => {
    fetchAll();
    const channel = supabase
      .channel(`public:${table}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, () => fetchAll())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  async function setData(updater) {
    const newArr = typeof updater === "function" ? updater(data) : updater;
    const oldIds = new Set(data.map((d) => d.id));
    const newIds = new Set(newArr.map((d) => d.id));

    const toDelete = data.filter((d) => !newIds.has(d.id));
    const toInsert = newArr.filter((d) => !oldIds.has(d.id));
    const toUpdate = newArr.filter((d) => oldIds.has(d.id));

    setDataState(newArr); // تحديث فوري بالواجهة قبل ما ننتظر الشبكة

    try {
      if (toDelete.length) {
        const { error } = await supabase.from(table).delete().in("id", toDelete.map((d) => d.id));
        if (error) throw error;
      }
      if (toInsert.length) {
        const { error } = await supabase.from(table).insert(toInsert.map(toSnake));
        if (error) throw error;
      }
      for (const item of toUpdate) {
        const { id, ...rest } = toSnake(item);
        const { error } = await supabase.from(table).update(rest).eq("id", id);
        if (error) throw error;
      }
    } catch (e) {
      console.error(`خطأ بالمزامنة مع ${table}:`, e.message);
      fetchAll(); // ارجع اسحب النسخة الصحيحة من القاعدة عند أي فشل
    }
  }

  return [data, setData, loaded];
}

/* ---------- shared UI atoms ---------- */

function StampBadge({ status }) {
  const map = {
    paid:      { label: "مدفوع",   color: "#3F7A5C" },
    unpaid:    { label: "غير مدفوع", color: "#B14432" },
    partial:   { label: "جزئي",    color: "#B8842E" },
    overdue:   { label: "متأخر",   color: "#B14432" },
    intransit: { label: "في الطريق", color: "#B8842E" },
    delivered: { label: "وصلت",    color: "#3F7A5C" },
    booked:    { label: "محجوزة",  color: "#2C4A63" },
  };
  const s = map[status] || { label: status, color: "#7C8794" };
  return (
    <span
      style={{
        display: "inline-block",
        border: `1.5px solid ${s.color}`,
        color: s.color,
        borderRadius: "999px",
        padding: "2px 12px",
        fontSize: "11px",
        letterSpacing: "0.05em",
        transform: "rotate(-3deg)",
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {s.label}
    </span>
  );
}

function Money({ amount, currency }) {
  return (
    <span style={{ fontFamily: "'IBM Plex Mono', monospace" }} dir="ltr">
      {fmt(amount)} {CUR_SYMBOL[currency] || currency}
    </span>
  );
}

function Card({ children, style }) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #E4DFD2",
        borderRadius: "10px",
        padding: "18px",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant = "primary", style, type = "button" }) {
  const variants = {
    primary: { background: "#0F1B2D", color: "#F5F2EA" },
    accent: { background: "#B8842E", color: "#fff" },
    ghost: { background: "transparent", color: "#0F1B2D", border: "1px solid #C9C2AE" },
    danger: { background: "transparent", color: "#B14432", border: "1px solid #B14432" },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "8px 14px",
        borderRadius: "7px",
        fontSize: "13.5px",
        fontWeight: 600,
        cursor: "pointer",
        border: "none",
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        transition: "opacity .15s",
        ...variants[variant],
        ...style,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.opacity = 0.85)}
      onMouseLeave={(e) => (e.currentTarget.style.opacity = 1)}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px" }}>
      <span style={{ color: "#7C8794", fontWeight: 600 }}>{label}</span>
      {children}
    </label>
  );
}

const inputStyle = {
  border: "1px solid #D8D2C0",
  borderRadius: "6px",
  padding: "7px 10px",
  fontSize: "13.5px",
  fontFamily: "'IBM Plex Sans Arabic', sans-serif",
  background: "#FBFAF6",
  outline: "none",
};

function Modal({ title, onClose, children }) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(15,27,45,0.45)",
        display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#FFFDF9", borderRadius: "12px", padding: "22px",
          width: "100%", maxWidth: "520px", maxHeight: "88vh", overflowY: "auto",
          border: "1px solid #E4DFD2",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h3 style={{ margin: 0, fontFamily: "'Tajawal', sans-serif", fontWeight: 700, color: "#0F1B2D" }}>{title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#7C8794" }}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, text }) {
  return (
    <div style={{ textAlign: "center", padding: "40px 10px", color: "#9AA2AC" }}>
      <Icon size={30} style={{ marginBottom: "8px", opacity: 0.6 }} />
      <div style={{ fontSize: "13.5px" }}>{text}</div>
    </div>
  );
}

/* ============================================================
   DASHBOARD
============================================================ */
function Dashboard({ inventory, customers, vendors, customerInvoices, vendorInvoices, shipments }) {
  const invValue = useMemo(() => {
    const byCur = {};
    inventory.forEach((i) => {
      byCur[i.currency] = (byCur[i.currency] || 0) + i.qty * i.unitCost;
    });
    return byCur;
  }, [inventory]);

  const receivables = useMemo(() => {
    const byCur = {};
    customerInvoices.filter((i) => i.status !== "paid").forEach((i) => {
      byCur[i.currency] = (byCur[i.currency] || 0) + Number(i.amount);
    });
    return byCur;
  }, [customerInvoices]);

  const payables = useMemo(() => {
    const byCur = {};
    vendorInvoices.filter((i) => i.status !== "paid").forEach((i) => {
      byCur[i.currency] = (byCur[i.currency] || 0) + Number(i.amount);
    });
    return byCur;
  }, [vendorInvoices]);

  const activeShipments = shipments.filter((s) => s.status !== "delivered").length;
  const overdueInvoices = customerInvoices.filter((i) => i.status !== "paid" && i.dueDate && i.dueDate < todayISO()).length;

  const CurRow = ({ obj }) => {
    const keys = Object.keys(obj);
    if (!keys.length) return <span style={{ color: "#9AA2AC" }}>لا يوجد</span>;
    return keys.map((c) => (
      <div key={c}><Money amount={obj[c]} currency={c} /></div>
    ));
  };

  const stat = (icon, label, content, color) => (
    <Card style={{ flex: "1 1 200px", minWidth: "180px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
        <div style={{ background: color + "18", color, borderRadius: "8px", padding: "8px" }}>{icon}</div>
        <span style={{ color: "#7C8794", fontSize: "13px", fontWeight: 600 }}>{label}</span>
      </div>
      <div style={{ fontSize: "18px", fontWeight: 700, color: "#0F1B2D" }}>{content}</div>
    </Card>
  );

  return (
    <div>
      <h2 style={{ fontFamily: "'Tajawal', sans-serif", color: "#0F1B2D", marginBottom: "4px" }}>لوحة التحكم العامة</h2>
      <p style={{ color: "#7C8794", fontSize: "13.5px", marginTop: 0, marginBottom: "18px" }}>نظرة عامة على المخزون، الذمم، الشحنات</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "18px" }}>
        {stat(<Boxes size={18} />, "قيمة المخزون", <CurRow obj={invValue} />, "#2C4A63")}
        {stat(<ArrowDownCircle size={18} />, "ذمم على العملاء", <CurRow obj={receivables} />, "#3F7A5C")}
        {stat(<ArrowUpCircle size={18} />, "مستحق للموردين", <CurRow obj={payables} />, "#B14432")}
        {stat(<Truck size={18} />, "شحنات نشطة", activeShipments, "#B8842E")}
      </div>
      {overdueInvoices > 0 && (
        <Card style={{ borderColor: "#B14432", background: "#FBEDEA", display: "flex", gap: "10px", alignItems: "center" }}>
          <AlertTriangle color="#B14432" size={20} />
          <span style={{ color: "#7A2B1D", fontSize: "13.5px" }}>
            لديك {overdueInvoices} فاتورة عميل متأخرة عن موعد الاستحقاق — راجع تبويب المتابعة في العملاء.
          </span>
        </Card>
      )}
      <div style={{ display: "flex", gap: "12px", marginTop: "12px", flexWrap: "wrap" }}>
        <Card style={{ flex: "1 1 260px" }}>
          <h4 style={{ marginTop: 0, color: "#0F1B2D" }}>عدد السجلات</h4>
          <div style={{ fontSize: "13.5px", color: "#4B5563", lineHeight: 2 }}>
            <div>عناصر المخزون: <b>{inventory.length}</b></div>
            <div>عملاء: <b>{customers.length}</b></div>
            <div>موردين: <b>{vendors.length}</b></div>
            <div>شحنات إجمالي: <b>{shipments.length}</b></div>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   INVENTORY
============================================================ */
function Inventory({ inventory, setInventory, movements, setMovements }) {
  const [modal, setModal] = useState(null); // {mode:'new'|'edit', item}
  const [moveModal, setMoveModal] = useState(null); // item
  const [q, setQ] = useState("");

  const filtered = inventory.filter((i) => (i.name + i.sku + i.warehouse).toLowerCase().includes(q.toLowerCase()));

  function saveItem(item) {
    if (item.id) {
      setInventory(inventory.map((i) => (i.id === item.id ? item : i)));
    } else {
      setInventory([...inventory, { ...item, id: uid() }]);
    }
    setModal(null);
  }
  function removeItem(id) {
    setInventory(inventory.filter((i) => i.id !== id));
  }
  function logMove(itemId, type, qty, note) {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    const delta = type === "in" ? Number(qty) : -Number(qty);
    setInventory(inventory.map((i) => (i.id === itemId ? { ...i, qty: i.qty + delta } : i)));
    setMovements([...movements, { id: uid(), itemId, type, qty: Number(qty), date: todayISO(), note, itemName: item.name }]);
    setMoveModal(null);
  }

  return (
    <div>
      <SectionHeader
        title="إدارة المخزون"
        sub="كمية، قيمة، مواقع، وحركة دخول/خروج البضاعة"
        action={<Btn variant="accent" onClick={() => setModal({ mode: "new", item: {} })}><Plus size={15} /> صنف جديد</Btn>}
      />
      <SearchBar q={q} setQ={setQ} placeholder="بحث بالاسم أو الكود أو المستودع…" />

      {filtered.length === 0 ? (
        <EmptyState icon={Boxes} text="لا يوجد أصناف بعد — أضف أول صنف للمخزون" />
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                {["الصنف", "الكود", "الكمية", "تكلفة الوحدة", "القيمة", "المستودع", ""].map((h) => (
                  <th key={h} style={thStyle}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.id} style={trStyle}>
                  <td style={tdStyle}>{i.name}</td>
                  <td style={tdStyle}>{i.sku}</td>
                  <td style={tdStyle}>
                    <span style={{ color: i.qty <= (i.minQty || 0) ? "#B14432" : "#1B2431", fontWeight: 700 }}>{i.qty}</span>
                    {" "}{i.unit}
                  </td>
                  <td style={tdStyle}><Money amount={i.unitCost} currency={i.currency} /></td>
                  <td style={tdStyle}><Money amount={i.qty * i.unitCost} currency={i.currency} /></td>
                  <td style={tdStyle}>{i.warehouse}</td>
                  <td style={tdStyle}>
                    <RowActions
                      onEdit={() => setModal({ mode: "edit", item: i })}
                      onDelete={() => removeItem(i.id)}
                      extra={<button title="تسجيل حركة" onClick={() => setMoveModal(i)} style={iconBtnStyle}><Package size={15} /></button>}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h4 style={{ color: "#0F1B2D", marginTop: "22px" }}>آخر حركات المخزون</h4>
      {movements.length === 0 ? (
        <EmptyState icon={Package} text="لا توجد حركات مسجلة بعد" />
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={tableStyle}>
            <thead><tr>{["التاريخ", "الصنف", "النوع", "الكمية", "ملاحظة"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
            <tbody>
              {[...movements].reverse().slice(0, 15).map((m) => (
                <tr key={m.id} style={trStyle}>
                  <td style={tdStyle}>{m.date}</td>
                  <td style={tdStyle}>{m.itemName}</td>
                  <td style={tdStyle}>{m.type === "in" ? <span style={{ color: "#3F7A5C" }}>دخول</span> : <span style={{ color: "#B14432" }}>خروج</span>}</td>
                  <td style={tdStyle}>{m.qty}</td>
                  <td style={tdStyle}>{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Modal title={modal.mode === "new" ? "صنف جديد" : "تعديل الصنف"} onClose={() => setModal(null)}>
          <ItemForm item={modal.item} onSave={saveItem} />
        </Modal>
      )}
      {moveModal && (
        <Modal title={`تسجيل حركة — ${moveModal.name}`} onClose={() => setMoveModal(null)}>
          <MoveForm onSave={(type, qty, note) => logMove(moveModal.id, type, qty, note)} />
        </Modal>
      )}
    </div>
  );
}

function ItemForm({ item, onSave }) {
  const [f, setF] = useState({
    name: item.name || "", sku: item.sku || "", qty: item.qty ?? 0, unit: item.unit || "قطعة",
    unitCost: item.unitCost ?? 0, currency: item.currency || "JOD", warehouse: item.warehouse || "", minQty: item.minQty ?? 0,
    id: item.id,
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} style={formGrid}>
      <Field label="اسم الصنف"><input style={inputStyle} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="الكود (SKU)"><input style={inputStyle} value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
      <Field label="الكمية"><input type="number" style={inputStyle} value={f.qty} onChange={(e) => setF({ ...f, qty: Number(e.target.value) })} /></Field>
      <Field label="الوحدة"><input style={inputStyle} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
      <Field label="تكلفة الوحدة"><input type="number" style={inputStyle} value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: Number(e.target.value) })} /></Field>
      <Field label="العملة">
        <select style={inputStyle} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
          {CUR.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="المستودع / الموقع"><input style={inputStyle} value={f.warehouse} onChange={(e) => setF({ ...f, warehouse: e.target.value })} /></Field>
      <Field label="حد أدنى للتنبيه"><input type="number" style={inputStyle} value={f.minQty} onChange={(e) => setF({ ...f, minQty: Number(e.target.value) })} /></Field>
      <Btn variant="primary" type="submit" style={{ marginTop: "6px" }}>حفظ</Btn>
    </form>
  );
}

function MoveForm({ onSave }) {
  const [type, setType] = useState("in");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(type, qty, note); }} style={formGrid}>
      <Field label="نوع الحركة">
        <select style={inputStyle} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="in">دخول</option>
          <option value="out">خروج</option>
        </select>
      </Field>
      <Field label="الكمية"><input type="number" min="1" style={inputStyle} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
      <Field label="ملاحظة (اختياري)"><input style={inputStyle} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: وارد شحنة رقم..." /></Field>
      <Btn variant="primary" type="submit">تسجيل</Btn>
    </form>
  );
}

/* ============================================================
   GENERIC PARTY (Vendors / Customers) MANAGER
============================================================ */
function PartyManager({ kind, parties, setParties, invoices, setInvoices, payments, setPayments, shipments }) {
  const isVendor = kind === "vendor";
  const [modal, setModal] = useState(null);
  const [detail, setDetail] = useState(null); // party being viewed
  const [q, setQ] = useState("");

  const filtered = parties.filter((p) => (p.name + p.country + (p.contactPerson || "")).toLowerCase().includes(q.toLowerCase()));

  function saveParty(p) {
    if (p.id) setParties(parties.map((x) => (x.id === p.id ? p : x)));
    else setParties([...parties, { ...p, id: uid() }]);
    setModal(null);
  }
  function removeParty(id) {
    setParties(parties.filter((p) => p.id !== id));
    setInvoices(invoices.filter((i) => i.partyId !== id));
    setPayments(payments.filter((p) => p.partyId !== id));
  }

  function partyBalance(partyId) {
    const byCur = {};
    invoices.filter((i) => i.partyId === partyId).forEach((i) => {
      byCur[i.currency] = (byCur[i.currency] || 0) + Number(i.amount);
    });
    payments.filter((p) => p.partyId === partyId).forEach((p) => {
      byCur[p.currency] = (byCur[p.currency] || 0) - Number(p.amount);
    });
    return byCur;
  }

  return (
    <div>
      <SectionHeader
        title={isVendor ? "إدارة الموردين" : "إدارة العملاء"}
        sub={isVendor ? "ملف كل مورد، فواتير المشتريات، المدفوعات" : "ملف كل عميل، الفواتير، متابعة التحصيل"}
        action={<Btn variant="accent" onClick={() => setModal({ mode: "new", party: {} })}><Plus size={15} /> {isVendor ? "مورد جديد" : "عميل جديد"}</Btn>}
      />
      <SearchBar q={q} setQ={setQ} placeholder="بحث بالاسم أو البلد أو الشخص المسؤول…" />

      {filtered.length === 0 ? (
        <EmptyState icon={isVendor ? Building2 : Users} text={isVendor ? "لا يوجد موردون بعد" : "لا يوجد عملاء بعد"} />
      ) : (
        <div style={{ display: "grid", gap: "10px", gridTemplateColumns: "repeat(auto-fill, minmax(260px,1fr))" }}>
          {filtered.map((p) => {
            const bal = partyBalance(p.id);
            const keys = Object.keys(bal);
            return (
              <Card key={p.id} style={{ cursor: "pointer" }}>
                <div onClick={() => setDetail(p)}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                    <div>
                      <div style={{ fontWeight: 700, color: "#0F1B2D" }}>{p.name}</div>
                      <div style={{ fontSize: "12.5px", color: "#7C8794" }}>{p.country}{p.city ? " · " + p.city : ""}</div>
                    </div>
                    <ChevronRight color="#B8842E" size={18} />
                  </div>
                  <div style={{ marginTop: "8px", fontSize: "12.5px", color: "#4B5563" }}>
                    {p.contactPerson && <div>المسؤول: {p.contactPerson}</div>}
                    {p.phone && <div dir="ltr">{p.phone}</div>}
                  </div>
                  <div style={{ marginTop: "8px" }}>
                    {keys.length === 0 ? (
                      <span style={{ fontSize: "12px", color: "#9AA2AC" }}>لا توجد فواتير</span>
                    ) : keys.map((c) => (
                      <div key={c} style={{ fontSize: "12.5px", color: bal[c] > 0 ? (isVendor ? "#B14432" : "#3F7A5C") : "#9AA2AC" }}>
                        {isVendor ? "مستحق له: " : "مستحق عليه: "}<Money amount={Math.abs(bal[c])} currency={c} />
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: "10px", display: "flex", gap: "6px" }}>
                  <button style={iconBtnStyle} title="تعديل" onClick={() => setModal({ mode: "edit", party: p })}><Pencil size={14} /></button>
                  <button style={iconBtnStyle} title="حذف" onClick={() => removeParty(p.id)}><Trash2 size={14} /></button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modal && (
        <Modal title={modal.mode === "new" ? (isVendor ? "مورد جديد" : "عميل جديد") : "تعديل البيانات"} onClose={() => setModal(null)}>
          <PartyForm kind={kind} party={modal.party} onSave={saveParty} />
        </Modal>
      )}

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <PartyDetail
            kind={kind}
            party={detail}
            invoices={invoices.filter((i) => i.partyId === detail.id)}
            payments={payments.filter((p) => p.partyId === detail.id)}
            shipments={shipments ? shipments.filter((s) => s.customerId === detail.id) : []}
            setInvoices={setInvoices}
            setPayments={setPayments}
            allInvoices={invoices}
            allPayments={payments}
          />
        </Modal>
      )}
    </div>
  );
}

function PartyForm({ kind, party, onSave }) {
  const isVendor = kind === "vendor";
  const [f, setF] = useState({
    name: party.name || "", country: party.country || "", city: party.city || "",
    contactPerson: party.contactPerson || "", phone: party.phone || "", whatsapp: party.whatsapp || "",
    email: party.email || "", wechat: party.wechat || "", bank: party.bank || "",
    notes: party.notes || "", id: party.id,
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} style={formGrid}>
      <Field label="اسم الشركة"><input required style={inputStyle} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="الدولة"><input style={inputStyle} value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></Field>
      <Field label="المدينة"><input style={inputStyle} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
      <Field label="الشخص المسؤول"><input style={inputStyle} value={f.contactPerson} onChange={(e) => setF({ ...f, contactPerson: e.target.value })} /></Field>
      <Field label="رقم الهاتف"><input style={inputStyle} dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label="واتساب"><input style={inputStyle} dir="ltr" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></Field>
      <Field label="وي شات"><input style={inputStyle} dir="ltr" value={f.wechat} onChange={(e) => setF({ ...f, wechat: e.target.value })} /></Field>
      <Field label="الإيميل"><input style={inputStyle} dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      {isVendor && <Field label="الحساب البنكي"><input style={inputStyle} value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} /></Field>}
      <Field label="ملاحظات">
        <textarea style={{ ...inputStyle, minHeight: "60px" }} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })}
          placeholder={isVendor ? "شروط الدفع، مدة التوريد…" : "مثلاً: التسليم عن طريق ميناء العقبة"} />
      </Field>
      <Btn variant="primary" type="submit">حفظ</Btn>
    </form>
  );
}

function PartyDetail({ kind, party, invoices, payments, setInvoices, setPayments, allInvoices, allPayments }) {
  const isVendor = kind === "vendor";
  const [tab, setTab] = useState("info");
  const [invModal, setInvModal] = useState(false);
  const [payModal, setPayModal] = useState(false);
  const [printInv, setPrintInv] = useState(null);

  function addInvoice(inv) {
    setInvoices([...allInvoices, { ...inv, id: uid(), partyId: party.id }]);
    setInvModal(false);
  }
  function addPayment(pay) {
    setPayments([...allPayments, { ...pay, id: uid(), partyId: party.id }]);
    setPayModal(false);
  }
  function markPaid(invId) {
    setInvoices(allInvoices.map((i) => (i.id === invId ? { ...i, status: "paid" } : i)));
  }
  function removeInvoice(id) {
    setInvoices(allInvoices.filter((i) => i.id !== id));
  }

  return (
    <div>
      <div style={{ display: "flex", gap: "8px", marginBottom: "14px", borderBottom: "1px solid #EEE9DC" }}>
        {[["info", "البيانات"], ["invoices", isVendor ? "فواتير المشتريات" : "الفواتير"], ["payments", "المدفوعات"]].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            style={{
              padding: "8px 4px", background: "none", border: "none", cursor: "pointer",
              borderBottom: tab === k ? "2px solid #B8842E" : "2px solid transparent",
              color: tab === k ? "#0F1B2D" : "#9AA2AC", fontWeight: 600, fontSize: "13px",
              fontFamily: "'IBM Plex Sans Arabic', sans-serif",
            }}>{label}</button>
        ))}
      </div>

      {tab === "info" && (
        <div style={{ fontSize: "13.5px", color: "#374151", lineHeight: 2 }}>
          <div>الدولة / المدينة: {party.country} {party.city && "· " + party.city}</div>
          {party.contactPerson && <div>الشخص المسؤول: {party.contactPerson}</div>}
          {party.phone && <div dir="ltr">هاتف: {party.phone}</div>}
          {party.whatsapp && <div dir="ltr">واتساب: {party.whatsapp}</div>}
          {party.wechat && <div dir="ltr">وي شات: {party.wechat}</div>}
          {party.email && <div dir="ltr">إيميل: {party.email}</div>}
          {isVendor && party.bank && <div>الحساب البنكي: {party.bank}</div>}
          {party.notes && <div style={{ marginTop: "6px", color: "#7C8794" }}>ملاحظات: {party.notes}</div>}
        </div>
      )}

      {tab === "invoices" && (
        <div>
          <Btn variant="accent" onClick={() => setInvModal(true)} style={{ marginBottom: "10px" }}><Plus size={14} /> فاتورة جديدة</Btn>
          {invoices.length === 0 ? <EmptyState icon={FileBarChart2} text="لا توجد فواتير بعد" /> : (
            <table style={tableStyle}>
              <thead><tr>{["رقم", "التاريخ", "الاستحقاق", "المبلغ", "الحالة", ""].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {invoices.map((i) => {
                  const overdue = i.status !== "paid" && i.dueDate && i.dueDate < todayISO();
                  return (
                    <tr key={i.id} style={trStyle}>
                      <td style={tdStyle}>{i.invoiceNo}</td>
                      <td style={tdStyle}>{i.date}</td>
                      <td style={tdStyle}>{i.dueDate || "—"}</td>
                      <td style={tdStyle}><Money amount={i.amount} currency={i.currency} /></td>
                      <td style={tdStyle}><StampBadge status={overdue ? "overdue" : i.status} /></td>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button style={iconBtnStyle} title="طباعة / إرسال للزبون" onClick={() => setPrintInv(i)}><Printer size={14} /></button>
                          {i.status !== "paid" && <button style={iconBtnStyle} title="وضع كمدفوعة" onClick={() => markPaid(i.id)}><CheckCircle2 size={14} /></button>}
                          <button style={iconBtnStyle} title="حذف" onClick={() => removeInvoice(i.id)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {invModal && (
            <Modal title="فاتورة جديدة" onClose={() => setInvModal(false)}>
              <InvoiceForm onSave={addInvoice} />
            </Modal>
          )}
          {printInv && (
            <PrintableInvoice invoice={printInv} party={party} kind={kind} onClose={() => setPrintInv(null)} />
          )}
        </div>
      )}

      {tab === "payments" && (
        <div>
          <Btn variant="accent" onClick={() => setPayModal(true)} style={{ marginBottom: "10px" }}><Plus size={14} /> تسجيل دفعة</Btn>
          {payments.length === 0 ? <EmptyState icon={Wallet} text="لا توجد مدفوعات مسجلة" /> : (
            <table style={tableStyle}>
              <thead><tr>{["التاريخ", "الطريقة", "المبلغ"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} style={trStyle}>
                    <td style={tdStyle}>{p.date}</td>
                    <td style={tdStyle}>{{ cash: "نقدي", bank: "بنكي", transfer: "تحويل" }[p.method]}</td>
                    <td style={tdStyle}><Money amount={p.amount} currency={p.currency} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {payModal && (
            <Modal title="تسجيل دفعة" onClose={() => setPayModal(false)}>
              <PaymentForm onSave={addPayment} />
            </Modal>
          )}
        </div>
      )}
    </div>
  );
}

function InvoiceForm({ onSave }) {
  const [f, setF] = useState({ invoiceNo: "", date: todayISO(), dueDate: "", amount: 0, currency: "JOD", status: "unpaid", description: "" });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} style={formGrid}>
      <Field label="رقم الفاتورة"><input style={inputStyle} value={f.invoiceNo} onChange={(e) => setF({ ...f, invoiceNo: e.target.value })} /></Field>
      <Field label="تاريخ الفاتورة"><input type="date" style={inputStyle} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="تاريخ الاستحقاق"><input type="date" style={inputStyle} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
      <Field label="وصف البضاعة / الخدمة (اختياري)"><textarea style={{ ...inputStyle, minHeight: "50px" }} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="مثلاً: 200 كغم دجاج مجمد، صنف كذا…" /></Field>
      <Field label="المبلغ"><input type="number" style={inputStyle} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
      <Field label="العملة">
        <select style={inputStyle} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CUR.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <Btn variant="primary" type="submit">حفظ الفاتورة</Btn>
    </form>
  );
}

function PaymentForm({ onSave }) {
  const [f, setF] = useState({ date: todayISO(), amount: 0, currency: "JOD", method: "bank" });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} style={formGrid}>
      <Field label="التاريخ"><input type="date" style={inputStyle} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="المبلغ"><input type="number" style={inputStyle} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
      <Field label="العملة">
        <select style={inputStyle} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CUR.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <Field label="طريقة الدفع">
        <select style={inputStyle} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
          <option value="cash">نقدي</option><option value="bank">بنكي</option><option value="transfer">تحويل</option>
        </select>
      </Field>
      <Btn variant="primary" type="submit">حفظ الدفعة</Btn>
    </form>
  );
}

/* ============================================================
   SHIPMENTS
============================================================ */
function Shipments({ shipments, setShipments, customers }) {
  const [modal, setModal] = useState(null);
  const [q, setQ] = useState("");
  const filtered = shipments.filter((s) => (s.carrier + s.blNumber + s.portArrival).toLowerCase().includes(q.toLowerCase()));

  function save(s) {
    if (s.id) setShipments(shipments.map((x) => (x.id === s.id ? s : x)));
    else setShipments([...shipments, { ...s, id: uid() }]);
    setModal(null);
  }
  function remove(id) { setShipments(shipments.filter((s) => s.id !== id)); }

  const custName = (id) => customers.find((c) => c.id === id)?.name || "—";

  const avgDays = (type) => {
    const list = shipments.filter((s) => s.type === type && s.shipDate && s.arrivalDate);
    if (!list.length) return null;
    const total = list.reduce((sum, s) => sum + (new Date(s.arrivalDate) - new Date(s.shipDate)) / 86400000, 0);
    return Math.round(total / list.length);
  };

  return (
    <div>
      <SectionHeader
        title="إدارة الشحن"
        sub="بحري وجوي، مرتبط بالعميل والفاتورة، متابعة حالة كل شحنة"
        action={<Btn variant="accent" onClick={() => setModal({ mode: "new", s: {} })}><Plus size={15} /> شحنة جديدة</Btn>}
      />
      <SearchBar q={q} setQ={setQ} placeholder="بحث بشركة الشحن أو رقم البوليصة أو ميناء الوصول…" />

      <div style={{ display: "flex", gap: "10px", marginBottom: "14px", flexWrap: "wrap" }}>
        <Card style={{ flex: "1 1 160px" }}>
          <div style={{ fontSize: "12px", color: "#7C8794" }}>متوسط مدة الشحن البحري</div>
          <div style={{ fontWeight: 700, color: "#0F1B2D" }}>{avgDays("sea") ?? "—"} يوم</div>
        </Card>
        <Card style={{ flex: "1 1 160px" }}>
          <div style={{ fontSize: "12px", color: "#7C8794" }}>متوسط مدة الشحن الجوي</div>
          <div style={{ fontWeight: 700, color: "#0F1B2D" }}>{avgDays("air") ?? "—"} يوم</div>
        </Card>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Truck} text="لا توجد شحنات مسجلة بعد" />
      ) : (
        <div style={{ display: "grid", gap: "10px", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))" }}>
          {filtered.map((s) => (
            <Card key={s.id}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {s.type === "sea" ? <Ship size={18} color="#2C4A63" /> : <Plane size={18} color="#2C4A63" />}
                  <div>
                    <div style={{ fontWeight: 700, color: "#0F1B2D" }}>{s.carrier || (s.type === "sea" ? "شحنة بحرية" : "شحنة جوية")}</div>
                    <div style={{ fontSize: "12px", color: "#7C8794" }}>العميل: {custName(s.customerId)}</div>
                  </div>
                </div>
                <StampBadge status={s.status} />
              </div>
              <div style={{ fontSize: "12.5px", color: "#4B5563", marginTop: "8px", lineHeight: 1.9 }}>
                {s.type === "sea" ? (
                  <>
                    <div>ميناء التحميل → الوصول: {s.portLoading || "—"} → {s.portArrival || "—"}</div>
                    <div dir="ltr">B/L: {s.blNumber || "—"} · Container: {s.containerNo || "—"}</div>
                  </>
                ) : (
                  <div dir="ltr">AWB: {s.blNumber || "—"} · {s.weight || 0} kg · {s.cbm || 0} CBM</div>
                )}
                <div>الإبحار/الإقلاع: {s.shipDate || "—"} — الوصول: {s.arrivalDate || "—"}</div>
                {s.fees ? <div>الرسوم: <Money amount={s.fees} currency={s.currency || "JOD"} /></div> : null}
              </div>
              <div style={{ marginTop: "10px", display: "flex", gap: "6px" }}>
                <button style={iconBtnStyle} onClick={() => setModal({ mode: "edit", s })}><Pencil size={14} /></button>
                <button style={iconBtnStyle} onClick={() => remove(s.id)}><Trash2 size={14} /></button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal.mode === "new" ? "شحنة جديدة" : "تعديل الشحنة"} onClose={() => setModal(null)}>
          <ShipmentForm s={modal.s} customers={customers} onSave={save} />
        </Modal>
      )}
    </div>
  );
}

function ShipmentForm({ s, customers, onSave }) {
  const [f, setF] = useState({
    type: s.type || "sea", customerId: s.customerId || "", carrier: s.carrier || "",
    portLoading: s.portLoading || "", portArrival: s.portArrival || "", blNumber: s.blNumber || "",
    containerNo: s.containerNo || "", weight: s.weight || "", cbm: s.cbm || "",
    shipDate: s.shipDate || "", arrivalDate: s.arrivalDate || "", status: s.status || "booked",
    fees: s.fees || "", currency: s.currency || "JOD", id: s.id,
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} style={formGrid}>
      <Field label="نوع الشحن">
        <select style={inputStyle} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="sea">بحري</option><option value="air">جوي</option>
        </select>
      </Field>
      <Field label="العميل المرتبط">
        <select style={inputStyle} value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}>
          <option value="">— بدون —</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="شركة الشحن"><input style={inputStyle} value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })} /></Field>
      {f.type === "sea" ? (
        <>
          <Field label="ميناء التحميل"><input style={inputStyle} value={f.portLoading} onChange={(e) => setF({ ...f, portLoading: e.target.value })} /></Field>
          <Field label="ميناء الوصول"><input style={inputStyle} value={f.portArrival} onChange={(e) => setF({ ...f, portArrival: e.target.value })} /></Field>
          <Field label="رقم البوليصة (B/L)"><input style={inputStyle} dir="ltr" value={f.blNumber} onChange={(e) => setF({ ...f, blNumber: e.target.value })} /></Field>
          <Field label="رقم الحاوية"><input style={inputStyle} dir="ltr" value={f.containerNo} onChange={(e) => setF({ ...f, containerNo: e.target.value })} /></Field>
        </>
      ) : (
        <>
          <Field label="رقم بوليصة الشحن الجوي (AWB)"><input style={inputStyle} dir="ltr" value={f.blNumber} onChange={(e) => setF({ ...f, blNumber: e.target.value })} /></Field>
          <Field label="الوزن (كغم)"><input type="number" style={inputStyle} value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} /></Field>
          <Field label="CBM"><input type="number" style={inputStyle} value={f.cbm} onChange={(e) => setF({ ...f, cbm: e.target.value })} /></Field>
        </>
      )}
      <Field label="تاريخ الإبحار/الإقلاع"><input type="date" style={inputStyle} value={f.shipDate} onChange={(e) => setF({ ...f, shipDate: e.target.value })} /></Field>
      <Field label="تاريخ الوصول المتوقع/الفعلي"><input type="date" style={inputStyle} value={f.arrivalDate} onChange={(e) => setF({ ...f, arrivalDate: e.target.value })} /></Field>
      <Field label="الحالة">
        <select style={inputStyle} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="booked">محجوزة</option>
          <option value="intransit">في الطريق</option>
          <option value="delivered">وصلت</option>
        </select>
      </Field>
      <Field label="الرسوم (اختياري)"><input type="number" style={inputStyle} value={f.fees} onChange={(e) => setF({ ...f, fees: e.target.value })} /></Field>
      <Field label="عملة الرسوم">
        <select style={inputStyle} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CUR.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <Btn variant="primary" type="submit">حفظ الشحنة</Btn>
    </form>
  );
}

/* ============================================================
   REPORTS
============================================================ */
function Reports({ customers, vendors, customerInvoices, vendorInvoices, shipments }) {
  const topCustomers = useMemo(() => {
    const totals = {};
    customerInvoices.forEach((i) => { totals[i.partyId] = (totals[i.partyId] || 0) + Number(i.amount); });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, total]) => ({ name: customers.find((c) => c.id === id)?.name || "—", total }));
  }, [customerInvoices, customers]);

  const topVendors = useMemo(() => {
    const totals = {};
    vendorInvoices.forEach((i) => { totals[i.partyId] = (totals[i.partyId] || 0) + Number(i.amount); });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, total]) => ({ name: vendors.find((v) => v.id === id)?.name || "—", total }));
  }, [vendorInvoices, vendors]);

  const shipmentCostByCustomer = useMemo(() => {
    const totals = {};
    shipments.forEach((s) => {
      if (!s.customerId || !s.fees) return;
      totals[s.customerId] = (totals[s.customerId] || 0) + Number(s.fees);
    });
    return Object.entries(totals).map(([id, total]) => ({ name: customers.find((c) => c.id === id)?.name || "—", total }));
  }, [shipments, customers]);

  const overdue = customerInvoices.filter((i) => i.status !== "paid" && i.dueDate && i.dueDate < todayISO());

  const barList = (items, color) => (
    items.length === 0 ? <EmptyState icon={FileBarChart2} text="لا توجد بيانات كافية بعد" /> : (
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {items.map((it, idx) => {
          const max = Math.max(...items.map((x) => x.total), 1);
          return (
            <div key={idx}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "3px" }}>
                <span>{it.name}</span><span style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(it.total)}</span>
              </div>
              <div style={{ background: "#EFEAE0", borderRadius: "4px", height: "7px" }}>
                <div style={{ width: `${(it.total / max) * 100}%`, background: color, height: "100%", borderRadius: "4px" }} />
              </div>
            </div>
          );
        })}
      </div>
    )
  );

  return (
    <div>
      <SectionHeader title="التقارير" sub="أفضل العملاء والموردين، الذمم المتأخرة، تكاليف الشحن" />
      <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(280px,1fr))" }}>
        <Card><h4 style={{ marginTop: 0, color: "#0F1B2D" }}>أعلى العملاء (حسب إجمالي الفواتير)</h4>{barList(topCustomers, "#3F7A5C")}</Card>
        <Card><h4 style={{ marginTop: 0, color: "#0F1B2D" }}>أعلى الموردين (حسب إجمالي المشتريات)</h4>{barList(topVendors, "#2C4A63")}</Card>
        <Card><h4 style={{ marginTop: 0, color: "#0F1B2D" }}>تكلفة الشحن حسب العميل</h4>{barList(shipmentCostByCustomer, "#B8842E")}</Card>
        <Card>
          <h4 style={{ marginTop: 0, color: "#0F1B2D" }}>فواتير عملاء متأخرة</h4>
          {overdue.length === 0 ? <EmptyState icon={Clock} text="لا توجد فواتير متأخرة 🎉" /> : (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {overdue.map((i) => (
                <div key={i.id} style={{ fontSize: "12.5px", display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F0ECE0", paddingBottom: "5px" }}>
                  <span>{customers.find((c) => c.id === i.partyId)?.name || "—"} — فاتورة {i.invoiceNo}</span>
                  <Money amount={i.amount} currency={i.currency} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   PRINTABLE INVOICE
============================================================ */
function PrintableInvoice({ invoice, party, kind, onClose }) {
  const isVendor = kind === "vendor";
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,27,45,0.55)", zIndex: 100, overflowY: "auto", padding: "20px" }}>
      <div className="no-print" style={{ maxWidth: "700px", margin: "0 auto 12px", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
        <Btn variant="accent" onClick={() => window.print()}><Printer size={15} /> طباعة / حفظ PDF</Btn>
        <Btn variant="ghost" onClick={onClose} style={{ background: "#fff" }}><X size={15} /> إغلاق</Btn>
      </div>
      <div className="print-area" style={{
        maxWidth: "700px", margin: "0 auto", background: "#fff", borderRadius: "10px",
        padding: "36px", fontFamily: "'IBM Plex Sans Arabic', sans-serif", color: "#1B2431",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", borderBottom: "3px solid #0F1B2D", paddingBottom: "16px", marginBottom: "20px" }}>
          <div>
            <div style={{ fontFamily: "'Tajawal', sans-serif", fontWeight: 800, fontSize: "20px", color: "#0F1B2D" }} dir="ltr">Moon Gate Co., Ltd</div>
            <div style={{ fontSize: "12px", color: "#7C8794", marginTop: "2px" }}>استيراد وتصدير</div>
          </div>
          <div style={{ textAlign: "end" }}>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#0F1B2D" }}>{isVendor ? "فاتورة مشتريات" : "فاتورة مبيعات"}</div>
            <div style={{ fontSize: "12.5px", color: "#7C8794" }}>رقم: {invoice.invoiceNo || "—"}</div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "22px", fontSize: "13px", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <div style={{ color: "#7C8794", fontWeight: 700, marginBottom: "4px" }}>{isVendor ? "من المورد" : "فاتورة إلى"}</div>
            <div style={{ fontWeight: 700 }}>{party.name}</div>
            <div>{party.country}{party.city ? " · " + party.city : ""}</div>
            {party.contactPerson && <div>{party.contactPerson}</div>}
            {party.phone && <div dir="ltr">{party.phone}</div>}
            {party.email && <div dir="ltr">{party.email}</div>}
          </div>
          <div style={{ textAlign: "end" }}>
            <div><span style={{ color: "#7C8794" }}>تاريخ الفاتورة: </span>{invoice.date || "—"}</div>
            <div><span style={{ color: "#7C8794" }}>تاريخ الاستحقاق: </span>{invoice.dueDate || "—"}</div>
            <div style={{ marginTop: "6px" }}><StampBadge status={invoice.status} /></div>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "20px" }}>
          <thead>
            <tr>
              <th style={{ ...thStyle, background: "#0F1B2D", color: "#F5F2EA" }}>الوصف</th>
              <th style={{ ...thStyle, background: "#0F1B2D", color: "#F5F2EA", width: "160px" }}>المبلغ</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={tdStyle}>{invoice.description || "بضاعة / خدمات حسب الاتفاق"}</td>
              <td style={tdStyle}><Money amount={invoice.amount} currency={invoice.currency} /></td>
            </tr>
          </tbody>
        </table>

        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "26px" }}>
          <div style={{ minWidth: "220px", borderTop: "2px solid #0F1B2D", paddingTop: "8px", display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "15px" }}>
            <span>الإجمالي</span>
            <Money amount={invoice.amount} currency={invoice.currency} />
          </div>
        </div>

        <div style={{ fontSize: "11.5px", color: "#9AA2AC", borderTop: "1px solid #EEE9DC", paddingTop: "10px" }}>
          شكراً لتعاملكم مع Moon Gate Co., Ltd
        </div>
      </div>
    </div>
  );
}

/* ---------- small shared helpers ---------- */
function SectionHeader({ title, sub, action }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
      <div>
        <h2 style={{ fontFamily: "'Tajawal', sans-serif", color: "#0F1B2D", margin: 0 }}>{title}</h2>
        <p style={{ color: "#7C8794", fontSize: "13px", margin: "2px 0 0" }}>{sub}</p>
      </div>
      {action}
    </div>
  );
}

function SearchBar({ q, setQ, placeholder }) {
  return (
    <div style={{ position: "relative", marginBottom: "14px", maxWidth: "360px" }}>
      <Search size={15} style={{ position: "absolute", insetInlineStart: "10px", top: "10px", color: "#9AA2AC" }} />
      <input
        value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
        style={{ ...inputStyle, width: "100%", paddingInlineStart: "32px" }}
      />
    </div>
  );
}

function RowActions({ onEdit, onDelete, extra }) {
  return (
    <div style={{ display: "flex", gap: "6px" }}>
      {extra}
      <button style={iconBtnStyle} onClick={onEdit}><Pencil size={14} /></button>
      <button style={iconBtnStyle} onClick={onDelete}><Trash2 size={14} /></button>
    </div>
  );
}

const tableStyle = { width: "100%", borderCollapse: "collapse", fontSize: "13px", background: "#fff", borderRadius: "8px", overflow: "hidden" };
const thStyle = { textAlign: "start", padding: "9px 10px", background: "#F0ECE0", color: "#5B6472", fontWeight: 700, fontSize: "12px", borderBottom: "1px solid #E4DFD2" };
const trStyle = { borderBottom: "1px solid #F0ECE0" };
const tdStyle = { padding: "9px 10px", color: "#1B2431" };
const iconBtnStyle = { background: "#F0ECE0", border: "none", borderRadius: "6px", padding: "6px", cursor: "pointer", color: "#374151", display: "flex" };
const formGrid = { display: "flex", flexDirection: "column", gap: "10px" };

/* ============================================================
   APP SHELL
============================================================ */
const NAV = [
  { key: "dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  { key: "inventory", label: "المخزون", icon: Boxes },
  { key: "vendors", label: "الموردين", icon: Building2 },
  { key: "customers", label: "العملاء", icon: Users },
  { key: "shipments", label: "الشحن", icon: Truck },
  { key: "reports", label: "التقارير", icon: FileBarChart2 },
];

function AppShell({ session }) {
  const [tab, setTab] = useState("dashboard");
  const [inventory, setInventory] = useCollection("inventory", []);
  const [movements, setMovements] = useCollection("movements", []);
  const [vendors, setVendors] = useCollection("vendors", []);
  const [vendorInvoices, setVendorInvoices] = useCollection("vendor_invoices", []);
  const [vendorPayments, setVendorPayments] = useCollection("vendor_payments", []);
  const [customers, setCustomers] = useCollection("customers", []);
  const [customerInvoices, setCustomerInvoices] = useCollection("customer_invoices", []);
  const [customerPayments, setCustomerPayments] = useCollection("customer_payments", []);
  const [shipments, setShipments] = useCollection("shipments", []);

  return (
    <div dir="rtl" style={{ fontFamily: "'IBM Plex Sans Arabic', sans-serif", background: "#F5F2EA", minHeight: "100vh", color: "#1B2431" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@500;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap');
        * { box-sizing: border-box; }
        input:focus, select:focus, textarea:focus { border-color: #B8842E !important; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-thumb { background: #D8D2C0; border-radius: 4px; }
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; inset: 0; width: 100%; margin: 0; border-radius: 0; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div style={{ display: "flex", minHeight: "100vh" }}>
        {/* Sidebar */}
        <div style={{ width: "210px", background: "#0F1B2D", color: "#F5F2EA", padding: "20px 14px", flexShrink: 0, height: "100vh", position: "relative", overflowY: "auto" }}>
          <div style={{ marginBottom: "26px", paddingInlineStart: "6px" }}>
            <div style={{ fontFamily: "'Tajawal', sans-serif", fontWeight: 800, fontSize: "17px", letterSpacing: "0.02em" }} dir="ltr">Moon Gate Co., Ltd</div>
            <div style={{ fontSize: "11px", color: "#8A97A8" }}>نظام إدارة الشركة</div>
          </div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {NAV.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                style={{
                  display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px",
                  background: tab === key ? "#B8842E" : "transparent",
                  color: tab === key ? "#0F1B2D" : "#D7DCE3",
                  border: "none", borderRadius: "8px", cursor: "pointer", textAlign: "start",
                  fontFamily: "'IBM Plex Sans Arabic', sans-serif", fontWeight: tab === key ? 700 : 500, fontSize: "13.5px",
                }}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </nav>
          <div style={{ position: "absolute", bottom: "18px", width: "182px" }}>
            <div style={{ borderTop: "1px solid #22304A", paddingTop: "12px", fontSize: "11.5px", color: "#8A97A8", wordBreak: "break-all" }}>
              {session?.user?.email}
            </div>
            <button
              onClick={() => supabase.auth.signOut()}
              style={{
                marginTop: "8px", width: "100%", background: "transparent", border: "1px solid #3A4A63",
                color: "#D7DCE3", borderRadius: "7px", padding: "7px 10px", cursor: "pointer",
                fontFamily: "'IBM Plex Sans Arabic', sans-serif", fontSize: "12.5px",
              }}
            >
              تسجيل خروج
            </button>
          </div>
        </div>

        {/* Main */}
        <div style={{ flex: 1, padding: "22px 26px", maxWidth: "1200px" }}>
          {tab === "dashboard" && (
            <Dashboard inventory={inventory} customers={customers} vendors={vendors}
              customerInvoices={customerInvoices} vendorInvoices={vendorInvoices} shipments={shipments} />
          )}
          {tab === "inventory" && (
            <Inventory inventory={inventory} setInventory={setInventory} movements={movements} setMovements={setMovements} />
          )}
          {tab === "vendors" && (
            <PartyManager kind="vendor" parties={vendors} setParties={setVendors}
              invoices={vendorInvoices} setInvoices={setVendorInvoices}
              payments={vendorPayments} setPayments={setVendorPayments} shipments={null} />
          )}
          {tab === "customers" && (
            <PartyManager kind="customer" parties={customers} setParties={setCustomers}
              invoices={customerInvoices} setInvoices={setCustomerInvoices}
              payments={customerPayments} setPayments={setCustomerPayments} shipments={shipments} />
          )}
          {tab === "shipments" && (
            <Shipments shipments={shipments} setShipments={setShipments} customers={customers} />
          )}
          {tab === "reports" && (
            <Reports customers={customers} vendors={vendors} customerInvoices={customerInvoices}
              vendorInvoices={vendorInvoices} shipments={shipments} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   LOGIN SCREEN
============================================================ */
function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setError("بيانات الدخول غير صحيحة، أو الحساب غير مُفعّل بعد.");
  }

  return (
    <div dir="rtl" style={{
      fontFamily: "'IBM Plex Sans Arabic', sans-serif", background: "#F5F2EA", minHeight: "100vh",
      display: "flex", alignItems: "center", justifyContent: "center", padding: "16px",
    }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap');`}</style>
      <form onSubmit={handleSubmit} style={{
        background: "#fff", border: "1px solid #E4DFD2", borderRadius: "12px", padding: "30px",
        width: "100%", maxWidth: "360px",
      }}>
        <div style={{ fontFamily: "'Tajawal', sans-serif", fontWeight: 800, fontSize: "19px", color: "#0F1B2D", marginBottom: "2px" }} dir="ltr">Moon Gate Co., Ltd</div>
        <div style={{ fontSize: "12.5px", color: "#7C8794", marginBottom: "22px" }}>تسجيل الدخول لنظام إدارة الشركة</div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <Field label="البريد الإلكتروني">
            <input type="email" required dir="ltr" style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="كلمة السر">
            <input type="password" required dir="ltr" style={inputStyle} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </div>

        {error && <div style={{ color: "#B14432", fontSize: "12.5px", marginTop: "10px" }}>{error}</div>}

        <Btn variant="primary" type="submit" style={{ width: "100%", justifyContent: "center", marginTop: "18px" }}>
          {loading ? "جاري الدخول…" : "دخول"}
        </Btn>

        <div style={{ fontSize: "11.5px", color: "#9AA2AC", marginTop: "16px", lineHeight: 1.7 }}>
          الحسابات تُنشأ من قِبل مدير النظام فقط. إذا ما عندك حساب، تواصل مع الإدارة.
        </div>
      </form>
    </div>
  );
}

/* ============================================================
   AUTH GATE — export
============================================================ */
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: "#7C8794", fontFamily: "sans-serif" }}>
        جاري التحميل…
      </div>
    );
  }

  return session ? <AppShell session={session} /> : <Login />;
}
