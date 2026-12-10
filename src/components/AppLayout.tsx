import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useHeaderMarketTicker } from "../hooks/useHeaderMarketTicker";

const navItems = [
  { to: "/", label: "BTC", short: "01" },
  { to: "/whale-tracker", label: "Smart Money", short: "02" },
  { to: "/grid-signals", label: "Grid", short: "03" },
  { to: "/event-prediction", label: "Prediction", short: "04" },
  { to: "/a-share-sector-funds", label: "A-Share Funds", short: "05" },
  { to: "/hk-sector-funds", label: "HK Funds", short: "06" },
  { to: "/about", label: "About / Contact", short: "07" }
];

export function AppLayout() {
  const location = useLocation();
  const headerTickerItems = useHeaderMarketTicker();
  const activeNav =
    navItems.find((item) =>
      item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to)
    ) ?? navItems[0];
  const activeNavIndex = Math.max(
    navItems.findIndex((item) => item.to === activeNav.to),
    0
  );
  const previousNavIndexRef = useRef(activeNavIndex);
  const navDirectionClass =
    activeNavIndex >= previousNavIndexRef.current ? "forward" : "backward";
  const stageMotionClass = location.pathname === "/" ? "home" : navDirectionClass;
  const navStyle = {
    ["--active-index" as const]: activeNavIndex,
    ["--nav-count" as const]: navItems.length
  } as CSSProperties;

  useEffect(() => {
    previousNavIndexRef.current = activeNavIndex;
  }, [activeNavIndex]);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-header-grid">
            <div className="app-brand-block" aria-label="Alpha X Crypto">
              <div className="app-brand-lockup">
                <div className="brand-mark" aria-hidden="true">
                  <span className="brand-mark-core" />
                  <span className="brand-mark-orbit" />
                  <span className="brand-mark-spark brand-mark-spark-a" />
                  <span className="brand-mark-spark brand-mark-spark-b" />
                </div>
                <div className="app-brand-copy">
                  <strong className="brand-name">Alpha X Crypto</strong>
                  <span className="brand-tagline">Crypto Market Workbench</span>
                </div>
              </div>
            </div>

            <nav className="top-nav" style={navStyle} aria-label="Main navigation">
              <span className="top-nav-indicator" aria-hidden="true">
                <span
                  key={`${activeNav.to}-${navDirectionClass}-fx`}
                  className={`top-nav-indicator-fx top-nav-indicator-fx-${navDirectionClass}`}
                />
                <span
                  key={`${activeNav.to}-${navDirectionClass}-rail`}
                  className={`top-nav-indicator-rail top-nav-indicator-rail-${navDirectionClass}`}
                />
              </span>
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    isActive ? "top-nav-item top-nav-item-active" : "top-nav-item"
                  }
                >
                  <span>{item.short}</span>
                  <strong>{item.label}</strong>
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="app-header-ticker" aria-label="24h Movers">
            <div className="app-header-ticker-track">
              {[0, 1].map((groupIndex) => (
                <div
                  key={`ticker-group-${groupIndex}`}
                  className="app-header-ticker-group"
                  aria-hidden={groupIndex === 1}
                >
                  {headerTickerItems.map((item, index) => (
                    <span
                      key={`ticker-${groupIndex}-${item.id}-${index}`}
                      className={`app-header-ticker-chip app-header-ticker-chip-${item.direction} ${
                        item.flashToken > 0
                          ? `app-header-ticker-chip-flash-${item.flashToken % 2 === 0 ? "a" : "b"}`
                          : ""
                      }`}
                    >
                      <strong>{item.badge}</strong>
                      <span className="app-header-ticker-chip-symbol">{item.symbol}</span>
                      <span className="app-header-ticker-chip-price">{item.priceLabel}</span>
                      <span
                        className={`app-header-ticker-chip-change app-header-ticker-chip-change-${item.direction}`}
                      >
                        {item.changeLabel}
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="main-shell">
        <section
          key={location.pathname}
          className={`content-stage content-stage-${stageMotionClass}`}
        >
          <div className="content-stage-body">
            <Outlet />
          </div>
        </section>
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="app-footer-brand">Alpha X Crypto</span>
          <span>
            Developed by <strong>Muhammad Ibrahim</strong>
          </span>
          <span>
            WhatsApp: <a href="https://wa.me/923485581969" target="_blank" rel="noreferrer">03485581969</a>
          </span>
          <span>
            Email: <a href="mailto:min955379@gmail.com">min955379@gmail.com</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
