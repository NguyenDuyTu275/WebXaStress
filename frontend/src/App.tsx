import { BrowserRouter, Link, Route, Routes } from 'react-router'
import DestroyPage from './pages/DestroyPage'
import SelectPage from './pages/SelectPage'

function NotFound() {
  return (
    <div className="page center-page">
      <div className="error-box big">
        <h2>404 – Trang này đã bị phá trước rồi 💥</h2>
        <p className="muted">Không còn gì ở đây cả, chỉ có một đống gạch vụn.</p>
        <Link to="/" className="btn btn-fire">
          ← Về trang chọn trường
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SelectPage />} />
        <Route path="/pha/:id" element={<DestroyPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}
