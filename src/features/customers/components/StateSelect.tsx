import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

const MENU_MAX_HEIGHT = 224

function getMenuPlacement(trigger: HTMLButtonElement) {
  const { top, bottom } = trigger.getBoundingClientRect()
  const spaceAbove = top - 8
  const spaceBelow = window.innerHeight - bottom - 8
  const above = spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow
  return { above, maxHeight: Math.max(0, Math.min(MENU_MAX_HEIGHT, above ? spaceAbove : spaceBelow)) }
}

/** State dropdown of /new-register, styled by NewRegisterPage.css. The label comes from the page. */
export function StateSelect({
  id,
  className,
  states,
  value,
  onChange,
  'aria-invalid': invalid,
  'aria-describedby': describedBy,
}: {
  id: string
  className: string
  states: readonly string[]
  value: string
  onChange: (state: string) => void
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', time: 0 })
  const [menu, setMenu] = useState<ReturnType<typeof getMenuPlacement> | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const open = menu !== null
  const options = value && !states.includes(value) ? ['', value, ...states] : ['', ...states]
  const listId = `${id}-options`

  function openMenu() {
    if (!triggerRef.current) return
    typed.current = { text: '', time: 0 }
    setActiveIndex(options.indexOf(value))
    setMenu(getMenuPlacement(triggerRef.current))
  }

  function selectState(option: string) {
    onChange(option)
    setMenu(null)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null)
    }
    const updatePlacement = () => {
      if (triggerRef.current) setMenu(getMenuPlacement(triggerRef.current))
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    window.addEventListener('resize', updatePlacement)
    window.addEventListener('scroll', updatePlacement)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      window.removeEventListener('resize', updatePlacement)
      window.removeEventListener('scroll', updatePlacement)
    }
  }, [open])

  useEffect(() => {
    const list = listRef.current
    const option = list?.children[activeIndex] as HTMLLIElement | undefined
    if (!list || !option) return
    const end = option.offsetTop + option.offsetHeight
    if (option.offsetTop < list.scrollTop) {
      list.scrollTop = option.offsetTop
    } else if (end > list.scrollTop + list.clientHeight) {
      list.scrollTop = end - list.clientHeight
    }
  }, [open, activeIndex])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        if (!open) {
          openMenu()
        } else {
          const step = event.key === 'ArrowDown' ? 1 : -1
          setActiveIndex((index) => Math.min(options.length - 1, Math.max(0, index + step)))
        }
        return
      case 'Home':
      case 'End':
        if (!open) return
        event.preventDefault()
        setActiveIndex(event.key === 'Home' ? 0 : options.length - 1)
        return
      case 'Enter':
      case ' ':
        if (!open) return
        event.preventDefault()
        selectState(options[activeIndex] ?? value)
        return
      case 'Escape':
        if (!open) return
        event.preventDefault()
        setMenu(null)
        return
    }

    if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey) return
    const time = Date.now()
    const key = event.key.toLowerCase()
    const text = time - typed.current.time < 650 ? typed.current.text + key : key
    typed.current = { time, text }
    const index = options.findIndex((option) => option.toLowerCase().startsWith(text))
    if (index < 0) return
    event.preventDefault()
    if (open) setActiveIndex(index)
    else onChange(options[index])
  }

  return (
    <div ref={rootRef} className="nr-select">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        aria-required="true"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onClick={() => (open ? setMenu(null) : openMenu())}
        onKeyDown={handleKeyDown}
        onBlur={() => setMenu(null)}
        className={className}
      >
        <span>{value || 'Select state'}</span>
        <ChevronDown aria-hidden="true" />
      </button>

      {menu && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="State"
          className={menu.above ? 'nr-select-above' : undefined}
          style={{ maxHeight: menu.maxHeight }}
        >
          {options.map((option, index) => (
            <li
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={value === option}
              data-active={activeIndex === index || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectState(option)}
            >
              <span>{option || 'Select state'}</span>
              {value === option && <Check aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
