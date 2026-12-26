import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { scrollToTop } from '../../lib/utils'
import { Footer } from './Footer'
import { Header } from './Header'
import { RouteFocus } from './RouteFocus'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    scrollToTop()
  }, [pathname])

  return null
}

export function StoreLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <ScrollToTop />
      <RouteFocus />
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
