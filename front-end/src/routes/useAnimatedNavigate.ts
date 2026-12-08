import { useCallback, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * `navigate` com a View Transitions API: elementos com o mesmo `view-transition-name`
 * se movem de uma página para a outra. Sem suporte no navegador, ou com a opção de
 * reduzir movimento ligada, navega normalmente.
 */
export function useAnimatedNavigate() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const onRendered = useRef<(() => void) | null>(null)

  // O navegador só fotografa a página nova depois que ela estiver na tela.
  useLayoutEffect(() => {
    onRendered.current?.()
    onRendered.current = null
  }, [pathname])

  return useCallback(
    (to: string) => {
      // Um clique duplo não navega duas vezes.
      if (window.location.pathname === to) return

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!document.startViewTransition || reducedMotion) {
        navigate(to)
        return
      }
      document.startViewTransition(
        () =>
          new Promise<void>(resolve => {
            onRendered.current?.()
            onRendered.current = resolve
            navigate(to)
          }),
      )
    },
    [navigate],
  )
}
