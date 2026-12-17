export interface NewsItem {
  id: number
  text: string
  kind: 'info' | 'event' | 'alert' | 'resist' | 'weak'
}

export default function NewsTicker({ items }: { items: NewsItem[] }) {
  const [latest, ...older] = items
  return (
    <div className="news">
      <div className="news-bar">
        <span className="news-label">🔴 TIN NÓNG</span>
        {latest && (
          <span key={latest.id} className={`news-latest kind-${latest.kind}`}>
            {latest.text}
          </span>
        )}
      </div>
      {older.length > 0 && (
        <ul className="news-log">
          {older.slice(0, 4).map((n) => (
            <li key={n.id} className={`kind-${n.kind}`}>
              {n.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
