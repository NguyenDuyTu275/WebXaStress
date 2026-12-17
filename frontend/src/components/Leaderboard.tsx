import { Link } from 'react-router'
import type { StatsSummary } from '../types'
import { formatNumber, timeAgo } from '../utils'

const MEDALS = ['🥇', '🥈', '🥉']

/** "Thuốc nổ TNT" -> "thuốc nổ TNT": chỉ hạ chữ cái đầu, giữ nguyên chữ viết tắt */
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

export default function Leaderboard({ stats }: { stats: StatsSummary | null }) {
  const maxUses = Math.max(1, ...(stats?.topMethods.map((m) => m.uses) ?? [1]))
  return (
    <div className="board">
      <section className="panel">
        <h2>🏆 Bảng phong thần</h2>
        <p className="muted small">Những ngôi trường được "yêu thương" nhiều nhất</p>
        {!stats || stats.topUniversities.length === 0 ? (
          <p className="muted">Chưa ai ra tay. Bạn sẽ là người mở màn?</p>
        ) : (
          <ol className="rank">
            {stats.topUniversities.slice(0, 8).map((u, i) => (
              <li key={u.universityId}>
                <span className="rank-no">{MEDALS[i] ?? `#${i + 1}`}</span>
                <span className="dot" style={{ background: u.color }} />
                <Link to={`/pha/${u.universityId}`} className="rank-name" title={u.name}>
                  <b>{u.shortName}</b> <span className="muted">{u.name}</span>
                </Link>
                <span className="num">{u.attacks} đòn</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel">
        <h2>🔥 Vũ khí được ưa chuộng</h2>
        {!stats || stats.topMethods.length === 0 ? (
          <p className="muted">Kho vũ khí còn nguyên, chưa ai đụng tới.</p>
        ) : (
          <ul className="weapon-bars">
            {stats.topMethods.slice(0, 6).map((m) => (
              <li key={m.methodId}>
                <span className="w-label">
                  {m.icon} {m.name}
                </span>
                <span className="w-bar">
                  <i style={{ width: `${(m.uses / maxUses) * 100}%` }} />
                </span>
                <span className="num">{m.uses}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>📡 Vừa xảy ra</h2>
        {!stats || stats.recent.length === 0 ? (
          <p className="muted">Yên bình đến lạ… chưa có vụ phá hoại nào.</p>
        ) : (
          <ul className="feed">
            {stats.recent.slice(0, 8).map((e) => (
              <li key={`${e.at}-${e.universityId}-${e.methodId}`}>
                <span className="feed-icon">{e.methodIcon}</span>
                <span>
                  <b>{e.shortName}</b> dính {lowerFirst(e.methodName)}{' '}
                  {e.razed ? <em className="razed-tag">SAN PHẲNG 💀</em> : <span className="muted">(-{formatNumber(e.damage)}%)</span>}
                  <time>{timeAgo(e.at)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
