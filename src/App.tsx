import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { BottomSheet, type SheetSnap } from './components/BottomSheet.tsx'
import { MetroMap, type MetroMapHandle } from './components/MetroMap.tsx'
import { SearchBar } from './components/SearchBar.tsx'
import { StationPanel } from './components/StationPanel.tsx'
import { demoLineSchedule, demoTravel, IS_DEMO, type DemoScenario } from './demo/demoData.ts'
import { getServiceDay, pickDayType, type DayTypeId } from './lib/serviceDay.ts'
import { readJson, writeJson } from './lib/storage.ts'
import type { Network } from './types/network.ts'

const PINS_KEY = 'mrt.pins.v1'
const DESKTOP_QUERY = '(min-width: 900px)'

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; network: Network }

function useNetwork(): LoadState {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}data/network.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<Network>
      })
      .then((network) => alive && setState({ status: 'ready', network }))
      .catch((e: Error) => alive && setState({ status: 'error', message: e.message }))
    return () => {
      alive = false
    }
  }, [])
  return state
}

/** 每分鐘更新一次「現在」，讓下一班車、末班倒數跟著變。 */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

export default function App() {
  const params = new URLSearchParams(window.location.search)
  const [scenario, setScenario] = useState<DemoScenario>(() => {
    const d = params.get('demo')
    return d === 'loading' || d === 'nodata' ? d : 'normal'
  })
  const load = useNetwork()
  const state: LoadState = scenario === 'loading' ? { status: 'loading' } : load

  return (
    <div className="app">
      {IS_DEMO && <DemoBanner scenario={scenario} onChange={setScenario} />}
      {state.status === 'loading' && (
        <div className="screen-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>正在載入路線圖…</p>
        </div>
      )}
      {state.status === 'error' && (
        <div className="screen-state" role="alert">
          <p>無法載入路線資料（{state.message}）。</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            重新載入
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <Main network={state.network} scenario={scenario} initialStation={params.get('s')} />
      )}
    </div>
  )
}

function DemoBanner({ scenario, onChange }: { scenario: DemoScenario; onChange: (s: DemoScenario) => void }) {
  const items: [DemoScenario, string][] = [
    ['normal', '正常'],
    ['loading', '載入中'],
    ['nodata', '無資料'],
  ]
  return (
    <div className="demo-banner" role="note">
      <strong>示意資料</strong>
      <span className="demo-banner__text">時刻與分鐘數都是假的</span>
      <span className="demo-banner__switch" role="radiogroup" aria-label="示意情境">
        {items.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={scenario === k} className={scenario === k ? 'on' : ''} onClick={() => onChange(k)}>
            {label}
          </button>
        ))}
      </span>
    </div>
  )
}

function Main({ network, scenario, initialStation }: { network: Network; scenario: DemoScenario; initialStation: string | null }) {
  const mapRef = useRef<MetroMapHandle>(null)
  const validInitial = initialStation && network.stations.some((s) => s.id === initialStation) ? initialStation : null
  const [originId, setOriginId] = useState<string | null>(validInitial)
  const [lineCode, setLineCode] = useState<string | null>(null)
  const [dayOverride, setDayOverride] = useState<DayTypeId | null>(null)
  const [sheetOpen, setSheetOpen] = useState(!!validInitial)
  const [snap, setSnap] = useState<SheetSnap>('half')
  const [pins, setPins] = useState<string[]>(() => {
    const saved = readJson<unknown>(PINS_KEY, [])
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : []
  })
  const now = useNow()
  const [dense, setDense] = useState(false)

  const station = originId ? network.stations.find((s) => s.id === originId) ?? null : null
  const code = station ? (station.codes.find((c) => c.code === lineCode) ?? station.codes[0]) : null

  const focusOnMap = useCallback((id: string) => {
    const desktop = window.matchMedia(DESKTOP_QUERY).matches
    const mapH = document.querySelector('.main__map')?.clientHeight ?? window.innerHeight
    // 上方：搜尋框＋起點說明約 110px；下方：手機面板半開佔 64%
    mapRef.current?.focusStation(id, 110, desktop ? 0 : mapH * 0.64)
  }, [])

  const select = useCallback(
    (id: string) => {
      const s = network.stations.find((x) => x.id === id)
      if (!s) return
      setOriginId(id)
      setLineCode(s.codes[0].code)
      setDayOverride(null)
      setSheetOpen(true)
      setSnap('half')
      focusOnMap(id)
    },
    [network, focusOnMap],
  )

  // 網址帶 ?s=車站id 時，開啟後直接選這站（方便分享與測試）
  useEffect(() => {
    if (validInitial) focusOnMap(validInitial)
  }, [validInitial, focusOnMap])

  const serviceDay = getServiceDay(now)
  const lineSchedule = useMemo(() => {
    if (!code) return null
    const base = demoLineSchedule(network, code.code, code.lineId, true, scenario)
    const today = pickDayType(serviceDay, base.dayTypes)
    const selected = dayOverride && base.dayTypes.includes(dayOverride) ? dayOverride : today
    const schedule = demoLineSchedule(network, code.code, code.lineId, selected === today, scenario)
    return { schedule, today, selected }
  }, [network, code, scenario, dayOverride, serviceDay.date, serviceDay.weekday]) // eslint-disable-line react-hooks/exhaustive-deps

  const travel = useMemo(() => (originId ? demoTravel(network, originId, scenario) : []), [network, originId, scenario])
  const minutes = useMemo(() => (originId ? new Map(travel.map((t) => [t.stationId, t.minutes])) : null), [originId, travel])

  const togglePin = () => {
    if (!originId) return
    const next = pins.includes(originId) ? pins.filter((p) => p !== originId) : [...pins, originId]
    setPins(next)
    writeJson(PINS_KEY, next)
  }

  return (
    <main className={`main ${sheetOpen ? 'main--sheet' : ''}`}>
      <div className="main__map">
        <MetroMap
          ref={mapRef}
          network={network}
          originId={originId}
          minutes={minutes}
          onSelect={select}
          onDenseChange={setDense}
        />
        <div className="overlay-top">
          <SearchBar network={network} pins={pins} onSelect={select} />
          {station && (
            <p className="map-legend" role="note">
              <span className="map-legend__origin" aria-hidden="true">起</span>
              <span>
                從<strong>{station.nameZh}</strong>出發，各站數字為分鐘數（估計）
              </span>
            </p>
          )}
          {dense && <p className="map-hint">車站太密時，點一下會先放大</p>}
        </div>
        <div className="map-controls">
          <button type="button" className="map-btn" aria-label="放大" onClick={() => mapRef.current?.zoomBy(1.4)}>
            ＋
          </button>
          <button type="button" className="map-btn" aria-label="縮小" onClick={() => mapRef.current?.zoomBy(1 / 1.4)}>
            －
          </button>
          <button type="button" className="map-btn map-btn--text" aria-label="顯示整張路線圖" onClick={() => mapRef.current?.fitAll()}>
            全圖
          </button>
        </div>
      </div>
      <BottomSheet
        open={sheetOpen && !!station}
        snap={snap}
        onSnapChange={setSnap}
        onClose={() => setSheetOpen(false)}
        label={station ? `${station.nameZh} 車站資訊` : '車站資訊'}
      >
        {station && code && lineSchedule && (
          <StationPanel
            network={network}
            station={station}
            lineCode={code.code}
            onLineChange={setLineCode}
            dayType={lineSchedule.selected}
            todayType={lineSchedule.today}
            onDayTypeChange={setDayOverride}
            schedule={lineSchedule.schedule}
            travel={travel}
            pinned={pins.includes(station.id)}
            onTogglePin={togglePin}
            onClose={() => setSheetOpen(false)}
          />
        )}
      </BottomSheet>
    </main>
  )
}
