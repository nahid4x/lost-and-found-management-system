import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Send, Gift, ArrowRight, Search, FileText, CircleCheck, Users,
  ShoppingBag, Package, TrendingUp,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api.js";
import "./home-stats.css";

const timeAgo = (d, t) => {
  if (!d) return "";
  const s = Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 3600) return t("hp.minAgo", { count: Math.max(1, Math.floor(s / 60)) });
  if (s < 86400) return t("hp.hoursAgo", { count: Math.floor(s / 3600) });
  return t("hp.daysAgo", { count: Math.floor(s / 86400) });
};

const toList = (res) => (Array.isArray(res) ? res : res?.items ?? []);
const typeOf = (r) => String(r.type || r.kind || "").toLowerCase();

// Real data: new items per day for the last 7 days (from /items/stats). Hover a point to see the day.
function Spark({ id, series, days }) {
  const data = series?.length > 1 ? series : [0, 0, 0, 0, 0, 0, 0];
  const W = 300, H = 60, padX = 10;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [padX + (i / (data.length - 1)) * (W - padX * 2), H - 10 - (v / max) * (H - 28)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg className="ns-wave" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".35" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W - padX} ${H} L${padX} ${H} Z`} fill={`url(#${id})`} />
      <path className="ns-wave-line" d={line} />
      {pts.map(([x, y], i) => (
        <circle key={i} className={i === pts.length - 1 ? "ns-pt ns-pt-last" : "ns-pt"} cx={x} cy={y} r={i === pts.length - 1 ? 4 : 2.6}>
          <title>{`${days?.[i] ?? ""}: ${data[i]}`}</title>
        </circle>
      ))}
    </svg>
  );
}

// week = real number of new items this week (from /items/stats), shown as a trend badge.
function StatCard({ n, icon: Icon, value, label, week, series, days, t }) {
  return (
    <div className={`ns-card ns-card-${n}`}>
      <span className="ns-icon"><Icon size={26} /></span>
      <div className="ns-body">
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
      {week > 0 && (
        <span className="ns-trend">
          <TrendingUp size={12} />
          {t("hp.thisWeek", { count: week, defaultValue: "+{{count}} this week" })}
        </span>
      )}
      <Spark id={`nsWv${n}`} series={series} days={days} />
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState([]);
  const [stats, setStats] = useState({ reports: 0, recovered: 0, looking: 0, searching: 0, week: {}, daily: {} });

  useEffect(() => {
    let alive = true;

    // Numbers come from the backend /stats endpoint (single source of truth).
    (async () => {
      try {
        const s = await api.get("/items/stats");
        if (!alive) return;
        setStats({
          reports: s?.reported ?? 0,
          recovered: s?.recovered ?? 0,
          looking: s?.openFound ?? 0,   // found items still looking for owners
          searching: s?.openLost ?? 0,  // lost items whose owners are still searching
          week: s?.week ?? {},
          daily: s?.daily ?? {},
        });
      } catch (e) {
        console.error("Home stats failed", e);
      }
    })();

    // Recently found list is independent of the stats.
    (async () => {
      try {
        const res = await api.get("/items/?limit=50");
        if (!alive) return;
        const list = toList(res);
        setRecent(
          list
            .filter((r) => typeOf(r) === "found")
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .slice(0, 8)
        );
      } catch (e) {
        console.error("Home load failed", e);
      }
    })();

    return () => { alive = false; };
  }, []);

  const onSearch = (e) => {
    e.preventDefault();
    navigate(`/found?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <>
      <section className="fh-hero">
        <div className="fh-hero-text">
          <h2>{t("hp.titleA")} <em>{t("hp.titleEm")}</em><br />{t("hp.titleC")}</h2>
          <p>{t("hp.intro")}</p>
          <div className="fi-actions" style={{ margin: 0 }}>
            <Link to="/report/lost" className="fi-btn fi-fancy fi-fancy-primary">
              <span className="fi-fancy-label"><Send size={16} /> {t("hp.reportLost")}</span>
            </Link>
            <Link to="/report/found" className="fi-btn fi-fancy fi-fancy-outline">
              <span className="fi-fancy-label"><Gift size={16} /> {t("hp.reportFound")}</span>
            </Link>
          </div>
        </div>

        <div className="fh-art" aria-hidden="true">
          <img src="/hero.png" alt="" className="fh-art-img" />
        </div>
      </section>

      <form className="fh-search" onSubmit={onSearch}>
        <Search size={18} className="fh-search-icon" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("hp.searchPh")}
        />
        <button type="submit">{t("hp.search")} <ArrowRight size={15} /></button>
      </form>

      <section className="ns-grid">
        <StatCard n={1} icon={FileText} value={stats.reports} week={stats.week.reported} series={stats.daily.reported} days={stats.daily.days} label={t("hp.reports")} t={t} />
        <StatCard n={2} icon={CircleCheck} value={stats.recovered} week={stats.week.recovered} series={stats.daily.recovered} days={stats.daily.days} label={t("hp.recovered")} t={t} />
        <StatCard n={3} icon={Users} value={stats.looking} week={stats.week.openFound} series={stats.daily.openFound} days={stats.daily.days} label={t("hp.looking")} t={t} />
        <StatCard n={4} icon={Search} value={stats.searching} week={stats.week.openLost} series={stats.daily.openLost} days={stats.daily.days} label={t("hp.searching")} t={t} />
      </section>

      <section className="fh-section">
        <div className="fh-sec-head">
          <span className="fh-sec-icon"><ShoppingBag size={20} /></span>
          <div>
            <h3>{t("hp.recentTitle")}</h3>
            <small>{t("hp.recentSub")}</small>
          </div>
          <Link to="/found" className="fh-viewall">{t("hp.viewAll")} <ArrowRight size={16} /></Link>
        </div>

        {recent.length === 0 ? (
          <div className="fh-empty">{t("hp.empty")} <Link to="/report/found">{t("hp.reportOne")}</Link></div>
        ) : (
          <div className="fh-row">
            {recent.map((it) => {
              const id = it.id || it._id;
              const img = it.photoUrl || it.imageUrl || it.images?.[0]?.url || it.images?.[0];
              return (
                <Link key={id} to={`/found/${id}`} className="fh-item">
                  <div className="fh-item-img">
                    {img ? <img src={img} alt="" loading="lazy" /> : <Package size={34} />}
                  </div>
                  <b>{it.title || it.name}</b>
                  {it.createdAt && <small>{timeAgo(it.createdAt, t)}</small>}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="fh-cta2">
        <span className="fh-cta2-orb fh-cta2-orb-a" />
        <span className="fh-cta2-orb fh-cta2-orb-b" />
        <span className="fh-cta2-ring" />
        <div className="fh-cta2-text">
          <span className="fh-cta2-eyebrow">{t("hp.ctaEyebrow")}</span>
          <h3>{t("hp.ctaTitle")}</h3>
          <p>{t("hp.ctaText")}</p>
        </div>
        <div className="fh-cta2-side">
          <img className="fh-cta2-logo" src="/logo.png" alt="" />
          <Link to="/report/found" className="fh-cta2-btn">
            {t("hp.ctaBtn")} <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </>
  );
}