import type { ReactNode } from 'react'

export function AuthLayout({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr_auto] px-6 py-8 sm:px-12">
      <p className="font-mono text-sm tracking-[0.25em]">DESKOS</p>
      <div className="flex items-center">
        <div className="w-full max-w-sm">
          <h1 className="display mb-10 text-5xl">{title}</h1>
          {children}
        </div>
      </div>
      {foot && <div className="label normal-case tracking-normal">{foot}</div>}
    </div>
  )
}

export function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props
  return (
    <label className="mb-5 block">
      <span className="label">{label}</span>
      <input className="field" {...rest} />
    </label>
  )
}
