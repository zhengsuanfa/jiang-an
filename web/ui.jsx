import { useEffect, useRef, useState } from 'react'
import {
  Users,
  TrafficCone,
  PersonStanding,
  Swords,
  Group,
  ScanLine,
  Route,
  PackageSearch,
  Search,
  Maximize2,
  X,
  ChevronDown,
  FileUp,
  Upload,
  ImageOff,
} from 'lucide-react'
import { photo, render } from './media.mjs'
import { states } from './records.mjs'
export const icons = [
  null,
  Users,
  TrafficCone,
  PersonStanding,
  Swords,
  Group,
  ScanLine,
  Route,
  PackageSearch,
  Search,
]
export function Btn({ icon: I, children, className = '', ...rest }) {
  return (
    <button className={'btn ' + className} {...rest}>
      {I && <I size={16} />}
      {children}
    </button>
  )
}
export function Tag({ s }) {
  return <span className={'tag s' + s}>{states[s]}</span>
}
export function Caption({ children, extra }) {
  return (
    <div className="caption">
      <h3>{children}</h3>
      {extra}
    </div>
  )
}
export function Select({ options, ...other }) {
  return (
    <label className="select">
      <select {...other}>
        {options.map((o) => {
          const [v, t] = Array.isArray(o) ? o : [o, o]
          return (
            <option value={v} key={v}>
              {t}
            </option>
          )
        })}
      </select>
      <ChevronDown size={13} />
    </label>
  )
}
export function Modal({ title, children, close, big }) {
  const el = useRef()
  useEffect(() => {
    let d = el.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={el}
      className={big ? 'big' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="dialog-inner">
        <Caption extra={<Btn icon={X} aria-label="关闭" onClick={close} />}>{title}</Caption>
        {children}
      </div>
    </dialog>
  )
}
export function FileBtn({
  children = '导入图片',
  onFiles,
  multiple = false,
  disabled = false,
  className = '',
}) {
  const input = useRef()
  return (
    <>
      <input
        hidden
        type="file"
        ref={input}
        multiple={multiple}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          let files = [...e.target.files]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
      <Btn icon={Upload} disabled={disabled} onClick={() => input.current.click()} className={className}>
        {children}
      </Btn>
    </>
  )
}
export function Picture({
  src,
  overlay,
  fit = 'cover',
  className = '',
  alt = '图片',
  onPoint,
  zoom = false,
  children,
}) {
  const el = useRef(),
    blur = useRef(),
    [show, setShow] = useState(false),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    const c = el.current
    c.width = 1
    c.height = 1
    setFailed(false)
    if (src)
      photo(src)
        .then((img) => {
          if (!live) return
          const a = overlay ? render(img, overlay) : img
          c.width = a.width
          c.height = a.height
          c.getContext('2d').drawImage(a, 0, 0)
          if (blur.current) blur.current.getContext('2d').drawImage(img, 0, 0, 60, 34)
        })
        .catch(() => {
          if (live) setFailed(true)
        })
    return () => {
      live = false
    }
  }, [src, overlay])
  function click(e) {
    if (!onPoint) return
    const c = el.current,
      b = c.getBoundingClientRect(),
      k = Math[fit === 'cover' ? 'max' : 'min'](b.width / c.width, b.height / c.height)
    const x = (e.clientX - b.left - b.width / 2) / (c.width * k) + 0.5,
      y = (e.clientY - b.top - b.height / 2) / (c.height * k) + 0.5
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPoint([x, y])
  }
  return (
    <div className={'picture ' + className + (onPoint ? ' drawing' : '')}>
      {fit === 'contain' && (
        <canvas className="blur" aria-hidden="true" ref={blur} width={60} height={34} />
      )}
      <canvas role="img" aria-label={alt} ref={el} style={{ objectFit: fit }} onClick={click} />
      {failed && (
        <span className="broken">
          <ImageOff />
          图片加载失败
        </span>
      )}
      {children}
      {zoom && (
        <Btn className="expand" aria-label="查看大图" icon={Maximize2} onClick={() => setShow(true)} />
      )}
      {show && (
        <Modal big title={alt} close={() => setShow(false)}>
          <Picture src={src} fit="contain" overlay={overlay} />
        </Modal>
      )}
    </div>
  )
}
export function useLocal(key, initial) {
  const [v, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial
    } catch {
      return initial
    }
  })
  return [
    v,
    (x) => {
      localStorage.setItem(key, JSON.stringify(x))
      set(x)
    },
  ]
}
