import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api'
import NewsTicker, { type NewsItem } from '../components/NewsTicker'
import { GameEngine, type EngineStatus } from '../game/engine'
import type { DestructionMethod, University } from '../types'
import { formatNumber, readableText } from '../utils'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=']

const INITIAL_STATUS: EngineStatus = {
  destruction: 0,
  running: [],
  razed: false,
  buildingsLeft: 0,
  buildingsTotal: 0,
  rebuilding: false,
}

function damageLabel(pct: number, razed: boolean) {
  if (razed || pct >= 99.5) return 'BÌNH ĐỊA 💀'
  if (pct >= 75) return 'Sắp thành bình địa'
  if (pct >= 50) return 'Tan hoang'
  if (pct >= 25) return 'Hư hại nặng'
  if (pct > 0.5) return 'Trầy xước nhẹ'
  return 'Còn nguyên vẹn 😇'
}

function formatDuration(ms: number) {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} giây` : `${Math.floor(s / 60)} phút ${s % 60} giây`
}

interface RazedInfo {
  elapsed: number
  at: number
}

/** Chờ tối đa bao lâu (ms) sau khi trường thành bình địa rồi mới hiện bảng tổng kết */
const RAZED_MAX_WAIT = 10000

export default function DestroyPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const newsId = useRef(0)
  const startRef = useRef(0)

  const [university, setUniversity] = useState<University | null>(null)
  const [methods, setMethods] = useState<DestructionMethod[]>([])
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<EngineStatus>(INITIAL_STATUS)
  const [news, setNews] = useState<NewsItem[]>([])
  const [attacks, setAttacks] = useState(0)
  const [usage, setUsage] = useState<Record<string, number>>({})
  const [muted, setMuted] = useState(() => localStorage.getItem('dt-muted') === '1')
  const [razed, setRazed] = useState<RazedInfo | null>(null)
  const [pendingRazed, setPendingRazed] = useState<RazedInfo | null>(null)
  const [toast, setToast] = useState<{ key: number; kind: 'resist' | 'weak'; quip: string } | null>(null)

  const pushNews = useCallback((text: string, kind: NewsItem['kind']) => {
    newsId.current += 1
    const item = { id: newsId.current, text, kind }
    setNews((prev) => [item, ...prev].slice(0, 6))
  }, [])

  // Tải thông tin trường + danh sách phương thức
  useEffect(() => {
    let alive = true
    setUniversity(null)
    setError(null)
    Promise.all([api.university(id), api.methods()])
      .then(([u, m]) => {
        if (!alive) return
        setUniversity(u)
        setMethods(m)
        document.title = `Đang phá ${u.shortName} – Đốt Trường Simulator`
      })
      .catch((e: Error) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [id])

  // Khởi tạo game engine
  useEffect(() => {
    const canvas = canvasRef.current
    if (!university || !canvas) return
    startRef.current = Date.now()
    setStatus(INITIAL_STATUS)
    setAttacks(0)
    setUsage({})
    setRazed(null)
    setPendingRazed(null)
    setNews([])
    const engine = new GameEngine(canvas, university, {
      onStatus: setStatus,
      onNews: (text) => pushNews(text, 'event'),
      onAttackEnd: (methodId, damage, wasRazed) => {
        api.recordDestruction({ universityId: university.id, methodId, damage, razed: wasRazed }).catch(() => {})
      },
      onRazed: () => {
        setPendingRazed({ elapsed: Date.now() - startRef.current, at: Date.now() })
        pushNews(
          `🚨 TIN KHẨN: ${university.name} chính thức bị xóa sổ khỏi bản đồ! Sinh viên được nghỉ học vô thời hạn 🎉`,
          'alert',
        )
      },
      onModifier: (kind, quip) => {
        setToast({ key: Date.now(), kind, quip })
        pushNews(`${kind === 'resist' ? '🛡️' : '🎯'} ${quip}`, kind)
      },
    })
    engine.setMuted(localStorage.getItem('dt-muted') === '1')
    engine.start()
    engineRef.current = engine
    pushNews(
      `📺 Trực tiếp từ ${university.name}: toàn bộ sinh viên, giảng viên đã được sơ tán an toàn. Chúc bạn phá vui vẻ!`,
      'info',
    )
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [university, pushNews])

  useEffect(() => {
    engineRef.current?.setMuted(muted)
    localStorage.setItem('dt-muted', muted ? '1' : '0')
  }, [muted])

  // Bảng "xóa sổ" chỉ hiện khi các hiệu ứng đã diễn xong, để còn kịp xem nấm hạt nhân, khủng long rời đi...
  const effectsRunning = status.running.length > 0
  useEffect(() => {
    if (!pendingRazed) return
    const delay = effectsRunning ? Math.max(0, RAZED_MAX_WAIT - (Date.now() - pendingRazed.at)) : 1200
    const timer = setTimeout(() => {
      setRazed(pendingRazed)
      setPendingRazed(null)
    }, delay)
    return () => clearTimeout(timer)
  }, [pendingRazed, effectsRunning])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])

  const trigger = useCallback(
    (m: DestructionMethod) => {
      const engine = engineRef.current
      if (!engine || !university) return
      if (!engine.trigger(m.id)) return
      setAttacks((a) => a + 1)
      setUsage((u) => ({ ...u, [m.id]: (u[m.id] ?? 0) + 1 }))
      const alive = engine.aliveBuildings().filter((b) => b.kind !== 'gate')
      const building = alive.length ? alive[Math.floor(Math.random() * alive.length)].label : 'khuôn viên trường'
      const template = m.news[Math.floor(Math.random() * m.news.length)] ?? m.description
      pushNews(`${m.icon} ${template.replace('{building}', building).replace('{school}', university.shortName)}`, 'event')
    },
    [university, pushNews],
  )

  const rebuild = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.rebuild()
    setRazed(null)
    setPendingRazed(null)
    setAttacks(0)
    setUsage({})
    startRef.current = Date.now()
    pushNews('🏗️ Nhà thầu thần tốc đã xây lại toàn bộ trường trong 3 giây. Kỷ lục thế giới!', 'info')
  }, [pushNews])

  // Phím tắt
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
      const idx = KEYS.indexOf(e.key)
      if (idx >= 0 && methods[idx]) trigger(methods[idx])
      else if (e.key === 'r' || e.key === 'R') rebuild()
      else if (e.key === 'm' || e.key === 'M') setMuted((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [methods, trigger, rebuild])

  const onCanvasPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine) return
    const p = engine.toWorld(e.clientX, e.clientY)
    engine.punch(p.x, p.y)
  }

  if (error) {
    return (
      <div className="page center-page">
        <div className="error-box big">
          <h2>😵 Ơ kìa!</h2>
          <p>{error}</p>
          <Link to="/" className="btn btn-fire">
            ← Quay lại chọn trường
          </Link>
        </div>
      </div>
    )
  }

  const pct = status.destruction
  const campusValue = university ? 1500 + university.durability * 250 : 0
  const level = pct >= 75 ? 'lv4' : pct >= 50 ? 'lv3' : pct >= 25 ? 'lv2' : 'lv1'
  const favorite = methods.reduce<DestructionMethod | null>(
    (best, m) => ((usage[m.id] ?? 0) > (best ? (usage[best.id] ?? 0) : 0) ? m : best),
    null,
  )

  return (
    <div className="page destroy-page" style={{ '--uni': university?.color ?? '#ff5722' } as CSSProperties}>
      <header className="topbar">
        <Link to="/" className="btn btn-ghost">
          ← Chọn trường khác
        </Link>
        <div className="topbar-title">
          {university ? (
            <>
              <span className="uni-badge" style={{ background: university.color, color: readableText(university.color) }}>
                {university.shortName}
              </span>
              <div>
                <h1>{university.name}</h1>
                <p className="muted small">
                  📍 {university.district} · Độ lì đòn {university.durability}/10
                  {university.resist && ` · 🛡️ Kháng: ${methods.find((m) => m.id === university.resist?.methodId)?.name ?? ''}`}
                  {university.weak && ` · 🎯 Yếu: ${methods.find((m) => m.id === university.weak?.methodId)?.name ?? ''}`}
                </p>
              </div>
            </>
          ) : (
            <h1 className="muted">Đang tải…</h1>
          )}
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={() => setMuted((v) => !v)} title="Bật/tắt âm thanh (M)">
            {muted ? '🔇' : '🔊'}
          </button>
          <button className="btn" onClick={rebuild} disabled={!university} title="Xây lại trường (R)">
            🏗️ Xây lại
          </button>
        </div>
      </header>

      <div className="destroy-layout">
        <div className="stage">
          <div className="canvas-wrap">
            <canvas ref={canvasRef} onPointerDown={onCanvasPointer} aria-label="Khuôn viên trường" />
            <div className="hud">
              <div className="hud-meter">
                <div className="hud-row">
                  <span>Mức độ phá hủy</span>
                  <b>{pct.toFixed(1)}%</b>
                </div>
                <div className="meter">
                  <i className={level} style={{ width: `${pct}%` }} />
                </div>
                <div className="hud-level">{damageLabel(pct, status.razed)}</div>
              </div>
              <div className="hud-chips">
                <span>💥 {attacks} đòn</span>
                <span>
                  🏢 {status.buildingsLeft}/{status.buildingsTotal} còn đứng
                </span>
                <span>💸 {formatNumber((pct / 100) * campusValue)} tỷ VNĐ</span>
              </div>
            </div>
            <div className="canvas-hint">👊 Bấm vào tòa nhà để đấm tay không</div>
            {toast && (
              <div key={toast.key} className={`toast toast-${toast.kind}`}>
                {toast.kind === 'resist' ? '🛡️ ' : '🎯 '}
                {toast.quip}
              </div>
            )}
            {status.rebuilding && <div className="building-banner">🏗️ Đang xây lại…</div>}
            {razed && university && (
              <div className="razed-overlay">
                <div className="razed-card">
                  <div className="razed-emoji">💀</div>
                  <h2>{university.shortName} ĐÃ BỊ XÓA SỔ!</h2>
                  <p>
                    {university.name} giờ chỉ còn là bãi đất trống. Sinh viên được nghỉ học vô thời hạn 🎉
                  </p>
                  <div className="razed-stats">
                    <div>
                      <b>{attacks}</b>
                      <span>đòn tấn công</span>
                    </div>
                    <div>
                      <b>{formatDuration(razed.elapsed)}</b>
                      <span>thời gian</span>
                    </div>
                    <div>
                      <b>{favorite ? favorite.icon : '👊'}</b>
                      <span>{favorite ? favorite.name : 'Tay không'}</span>
                    </div>
                  </div>
                  <div className="razed-actions">
                    <button className="btn btn-fire" onClick={rebuild}>
                      🏗️ Xây lại & phá tiếp
                    </button>
                    <button className="btn" onClick={() => navigate('/')}>
                      🎯 Phá trường khác
                    </button>
                    <button className="btn btn-ghost" onClick={() => setRazed(null)}>
                      👀 Ngắm đống đổ nát
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <NewsTicker items={news} />
        </div>

        <aside className="arsenal">
          <h2>☠️ Bước 2: Chọn cách phá</h2>
          <div className="method-grid">
            {methods.map((m, i) => {
              const running = status.running.includes(m.id)
              const isWeak = university?.weak?.methodId === m.id
              const isResist = university?.resist?.methodId === m.id
              return (
                <button
                  key={m.id}
                  className={`method ${running ? 'running' : ''}`}
                  onClick={() => trigger(m)}
                  disabled={!university || running || status.rebuilding}
                  title={m.description}
                >
                  <span className="m-icon">{m.icon}</span>
                  <span className="m-name">{m.name}</span>
                  <span className="m-power" aria-label={`Sức tàn phá ${m.power}/5`}>
                    {Array.from({ length: 5 }, (_, k) => (
                      <i key={k} className={k < m.power ? 'on' : ''} />
                    ))}
                  </span>
                  {isWeak && <span className="m-tag weak">×1.75</span>}
                  {isResist && <span className="m-tag resist">×0.5</span>}
                  <kbd>{KEYS[i]}</kbd>
                  {running && <span className="m-running">Đang diễn ra…</span>}
                </button>
              )
            })}
          </div>
          <p className="arsenal-foot muted small">
            Phím tắt: <kbd>1</kbd>–<kbd>9</kbd> <kbd>0</kbd> <kbd>-</kbd> <kbd>=</kbd> chọn vũ khí · <kbd>R</kbd> xây
            lại · <kbd>M</kbd> tắt tiếng. Có thể tung nhiều đòn cùng lúc!
          </p>
        </aside>
      </div>
    </div>
  )
}
