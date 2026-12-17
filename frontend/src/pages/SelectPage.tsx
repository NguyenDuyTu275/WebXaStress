import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import Leaderboard from '../components/Leaderboard'
import UniversityCard from '../components/UniversityCard'
import type { StatsSummary, University } from '../types'
import { formatNumber, normalizeVi } from '../utils'

type SortKey = 'name' | 'attacks' | 'durability' | 'weak'

const ALL = 'Tất cả'

/** Bỏ tiền tố "Trường", "Đại học", "Học viện" để sắp xếp theo tên riêng */
const sortName = (name: string) => name.replace(/^(Trường\s+)?(Đại học|Học viện)\s+/i, '')
const byName = (a: University, b: University) => sortName(a.name).localeCompare(sortName(b.name), 'vi')

export default function SelectPage() {
  const navigate = useNavigate()
  const [universities, setUniversities] = useState<University[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<StatsSummary | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(ALL)
  const [sort, setSort] = useState<SortKey>('name')

  const load = useCallback(() => {
    setError(null)
    api
      .universities()
      .then(setUniversities)
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    document.title = 'Đốt Trường Simulator – Chọn trường để phá'
    load()
    const refresh = () => {
      api
        .stats()
        .then(setStats)
        .catch(() => {})
    }
    refresh()
    const timer = setInterval(refresh, 10000)
    return () => clearInterval(timer)
  }, [load])

  const categories = useMemo(() => {
    const set = new Set((universities ?? []).map((u) => u.category))
    return [ALL, ...[...set].sort((a, b) => a.localeCompare(b, 'vi'))]
  }, [universities])

  const filtered = useMemo(() => {
    const q = normalizeVi(query)
    const list = (universities ?? []).filter(
      (u) =>
        (category === ALL || u.category === category) &&
        (!q || [u.name, u.shortName, u.district, u.category].some((f) => normalizeVi(f).includes(q))),
    )
    const attacks = (id: string) => stats?.perUniversity[id]?.attacks ?? 0
    return list.sort((a, b) => {
      switch (sort) {
        case 'attacks':
          return attacks(b.id) - attacks(a.id) || byName(a, b)
        case 'durability':
          return b.durability - a.durability || byName(a, b)
        case 'weak':
          return a.durability - b.durability || byName(a, b)
        default:
          return byName(a, b)
      }
    })
  }, [universities, query, category, sort, stats])

  const pickRandom = () => {
    const pool = filtered.length ? filtered : universities ?? []
    if (pool.length) navigate(`/pha/${pool[Math.floor(Math.random() * pool.length)].id}`)
  }

  return (
    <div className="page select-page">
      <header className="hero">
        <div className="embers" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 5}s` }} />
          ))}
        </div>
        <p className="hero-kicker">Phiên bản Hà Nội · Mùa thi 2026</p>
        <h1 className="logo">
          ĐỐT TRƯỜNG <span>SIMULATOR</span>
        </h1>
        <p className="tagline">
          Deadline dí sát nút? Điểm thi không như mơ? Chọn ngôi trường bạn "thương" nhất ở Hà Nội rồi xả stress bằng
          thuốc nổ, thiên thạch, zombie hay… bom hạt nhân. 🔥
        </p>
        <div className="hero-stats">
          <div>
            <b>{universities?.length ?? '–'}</b>
            <span>trường đang chờ</span>
          </div>
          <div>
            <b>{formatNumber(stats?.totalAttacks ?? 0)}</b>
            <span>đòn đã tung</span>
          </div>
          <div>
            <b>{formatNumber(stats?.totalRazed ?? 0)}</b>
            <span>lần san phẳng</span>
          </div>
        </div>
      </header>

      <main className="select-layout">
        <section className="picker">
          <div className="section-head">
            <h2>🎯 Bước 1: Chọn "nạn nhân"</h2>
            <button className="btn btn-fire" onClick={pickRandom} disabled={!universities?.length}>
              🎲 Chọn ngẫu nhiên
            </button>
          </div>
          <div className="toolbar">
            <input
              className="search"
              type="search"
              placeholder="🔎 Tìm trường… (vd: bach khoa, NEU, Cầu Giấy)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="name">Sắp xếp: A → Z</option>
              <option value="attacks">Bị phá nhiều nhất</option>
              <option value="durability">Lì đòn nhất</option>
              <option value="weak">Dễ phá nhất</option>
            </select>
          </div>
          <div className="chips">
            {categories.map((c) => (
              <button key={c} className={`chip ${c === category ? 'active' : ''}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>

          {error && (
            <div className="error-box">
              <p>😵 Không tải được danh sách trường: {error}</p>
              <p className="muted small">Kiểm tra server NestJS đã chạy chưa (npm run dev ở thư mục gốc).</p>
              <button className="btn" onClick={load}>
                Thử lại
              </button>
            </div>
          )}
          {!universities && !error && <div className="loading">Đang điểm danh các trường… 🏫</div>}

          <div className="uni-grid">
            {filtered.map((u) => (
              <UniversityCard
                key={u.id}
                university={u}
                attacks={stats?.perUniversity[u.id]?.attacks ?? 0}
                razed={stats?.perUniversity[u.id]?.razed ?? 0}
                onPick={() => navigate(`/pha/${u.id}`)}
              />
            ))}
          </div>
          {universities && filtered.length === 0 && (
            <div className="empty">Không tìm thấy trường nào. Hay là trường đó bị phá mất rồi? 🤔</div>
          )}
        </section>

        <aside className="side">
          <Leaderboard stats={stats} />
        </aside>
      </main>

      <footer className="footer">
        Trò chơi mô phỏng hư cấu, chỉ để giải trí. Mọi tòa nhà, chỉ số và câu đùa đều là tưởng tượng – không có ngôi
        trường hay người thật nào bị tổn hại 😇. Ngoài đời hãy yêu trường mình nhé!
      </footer>
    </div>
  )
}
