export default function Loading() {
  return <div role="status" aria-label="Loading workspace" className="skeleton-layout"><div className="skeleton skeleton-title"/><div className="skeleton skeleton-hero"/><div className="stats-grid">{[1,2,3,4].map(n => <div className="skeleton skeleton-stat" key={n}/>)}</div><div className="dashboard-grid"><div className="skeleton skeleton-panel"/><div className="skeleton skeleton-panel"/></div><span className="sr-only">Loading…</span></div>;
}
