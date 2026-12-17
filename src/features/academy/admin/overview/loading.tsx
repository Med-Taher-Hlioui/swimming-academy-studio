export function AdminLoading() {
  return <main className="overview-loading" aria-busy="true">
    <p role="status">Chargement de l’espace administrateur…</p>
    <div aria-hidden="true"><div className="overview-skeleton" style={{height:64,maxWidth:380}} />
      <div className="overview-metrics">{[1,2,3,4].map(key => <div key={key} className="overview-skeleton" />)}</div>
      <div className="overview-grid"><div className="overview-skeleton" style={{height:320}} /><div className="overview-skeleton" style={{height:320}} /></div>
    </div>
  </main>;
}
