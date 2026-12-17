import type { CSSProperties } from 'react'
import type { University } from '../types'
import { readableText } from '../utils'

interface Props {
  university: University
  attacks: number
  razed: number
  onPick: () => void
}

export default function UniversityCard({ university: u, attacks, razed, onPick }: Props) {
  return (
    <button className="uni-card" onClick={onPick} style={{ '--uni': u.color } as CSSProperties}>
      <div className="uni-top">
        <span className="uni-badge" style={{ background: u.color, color: readableText(u.color) }}>
          {u.shortName}
        </span>
        <span className="uni-tag">{u.category}</span>
      </div>
      <h3 className="uni-name">{u.name}</h3>
      <div className="uni-meta">📍 {u.district}</div>
      <p className="uni-motto">“{u.motto}”</p>
      <div className="uni-dur" title="Độ lì đòn càng cao càng khó phá">
        <span>Độ lì đòn</span>
        <div className="bar">
          <i style={{ width: `${u.durability * 10}%` }} />
        </div>
        <b>{u.durability}/10</b>
      </div>
      <div className="uni-foot">
        <span>💀 Bị phá {attacks} lần</span>
        {razed > 0 && <span>🏚️ San phẳng {razed}</span>}
      </div>
      <div className="uni-cta">PHÁ NGAY 🔥</div>
    </button>
  )
}
