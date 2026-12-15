import { useId, useMemo, useState } from 'react'
import { searchStations } from '../lib/search.ts'
import type { Network } from '../types/network.ts'
import { LineBadge } from './LineBadge.tsx'

interface Props {
  network: Network
  pins: string[]
  onSelect: (stationId: string) => void
}

export function SearchBar({ network, pins, onSelect }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const listId = useId()
  const results = useMemo(() => searchStations(network.stations, query), [network, query])
  const lineById = useMemo(() => new Map(network.lines.map((l) => [l.id, l])), [network])
  const pinned = pins.map((id) => network.stations.find((s) => s.id === id)).filter((s) => !!s)

  const choose = (id: string) => {
    onSelect(id)
    setQuery('')
    setOpen(false)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <div className="search">
      <div className="search__box">
        <svg className="search__icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 21 21" />
        </svg>
        <input
          type="search"
          className="search__input"
          placeholder="搜尋站名、英文或站號（例：R10）"
          aria-label="搜尋車站"
          aria-controls={listId}
          aria-expanded={open && !!query.trim()}
          role="combobox"
          aria-autocomplete="list"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) choose(results[0].id)
            if (e.key === 'Escape') {
              setQuery('')
              setOpen(false)
            }
          }}
        />
        {query && (
          <button type="button" className="search__clear" aria-label="清除搜尋" onClick={() => setQuery('')}>
            ×
          </button>
        )}
      </div>
      {open && query.trim() && (
        <ul className="search__results" id={listId} role="listbox" aria-label="搜尋結果">
          {results.length === 0 ? (
            <li className="search__empty" role="option" aria-selected="false" aria-disabled="true">
              找不到「{query.trim()}」。可以試試中文站名、英文站名或站號，例如「台北車站」、「Taipei」、「BL12」。
            </li>
          ) : (
            results.map((s) => (
              <li key={s.id} role="option" aria-selected="false">
                <button type="button" className="search__result" onClick={() => choose(s.id)}>
                  <span className="search__badges">
                    {s.codes.map((c) => {
                      const line = lineById.get(c.lineId)
                      return line ? <LineBadge key={c.code} line={line} /> : null
                    })}
                  </span>
                  <span className="search__name">{s.nameZh}</span>
                  <span className="search__meta">
                    {s.nameEn}・{s.codes.map((c) => c.code).join('／')}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {pinned.length > 0 && (
        <div className="pins" aria-label="釘選的車站">
          {pinned.map((s) => (
            <button key={s.id} type="button" className="pins__chip" onClick={() => choose(s.id)}>
              <span aria-hidden="true">★</span> {s.nameZh}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
