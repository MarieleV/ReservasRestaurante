import type { ReactNode } from 'react'
import { TableSetting } from '@/shared/components/TableSetting'

/** Apresentação do restaurante de um lado, formulário do outro. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.15fr_1fr]">
      <header className="relative overflow-hidden bg-guava px-5 sm:px-8 lg:px-14 pt-6 lg:pt-12 h-72 sm:h-80 lg:h-screen lg:sticky lg:top-0">
        <p className="relative z-10 text-7xl sm:text-8xl lg:text-[9.5rem] leading-[0.85] font-extrabold tracking-[-0.045em] -ml-1 lg:-ml-2">Nobre</p>
        <p className="relative z-10 mt-5 lg:mt-8 text-lg lg:text-2xl leading-snug font-medium max-w-[11rem] sm:max-w-xs lg:max-w-sm">
          Almoço das 12h às 14h30 e jantar das 19h às 22h, de segunda a sexta.
        </p>
        <TableSetting guests={8} staggered className="absolute w-80 -right-28 -bottom-28 sm:w-[26rem] sm:-right-16 sm:-bottom-32 lg:w-[min(46rem,88vh)] lg:-right-32 lg:-bottom-44" />
      </header>

      <main className="flex items-center px-5 sm:px-8 lg:px-16 py-10">
        <div className="w-full max-w-md">
          <h1 className="text-4xl font-bold tracking-tight mb-7">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}
