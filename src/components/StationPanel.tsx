import { useMemo, useState } from "react";
import { DAY_TYPE_LABEL, type DayTypeId } from "../lib/serviceDay.ts";
import type { Network, NetworkStation } from "../types/network.ts";
import type {
  DirectionSchedule,
  LineSchedule,
  TravelResult,
} from "../types/schedule.ts";
import { LineBadge } from "./LineBadge.tsx";

interface Props {
  network: Network;
  station: NetworkStation;
  lineCode: string;
  onLineChange: (code: string) => void;
  dayType: DayTypeId;
  todayType: DayTypeId;
  onDayTypeChange: (d: DayTypeId) => void;
  /** null：時刻表還在載入或載入失敗 */
  schedule: LineSchedule | null;
  scheduleError: string | null;
  holidayNote: string | null;
  travel: TravelResult[];
  pinned: boolean;
  onTogglePin: () => void;
  onClose: () => void;
}

export function StationPanel(props: Props) {
  const { network, station, lineCode, schedule, dayType, todayType } = props;
  const lineById = useMemo(
    () => new Map(network.lines.map((l) => [l.id, l])),
    [network],
  );
  const isToday = dayType === todayType;

  // 需要出站的轉乘（例：新埔 ↔ 新埔民生），在標題下提示
  const walkTransfers = useMemo(() => {
    const codes = new Set(station.codes.map((c) => c.code));
    const seen = new Set<string>();
    return network.transfers
      .filter((t) => codes.has(t.from) && !t.onSite)
      .map((t) =>
        network.stations.find((s) => s.codes.some((c) => c.code === t.to)),
      )
      .filter(
        (s): s is NetworkStation => !!s && !seen.has(s.id) && !!seen.add(s.id),
      );
  }, [network, station]);

  return (
    <div className="panel">
      <header className="panel__header">
        <div className="panel__title-row">
          <div className="panel__title-block">
            <h2 className="panel__title">{station.nameZh}</h2>
            <p className="panel__subtitle">
              {station.codes.length === 1 && (
                <LineBadge
                  line={lineById.get(station.codes[0].lineId)!}
                  withName
                />
              )}
              <span>
                {station.nameEn}・{station.codes.map((c) => c.code).join("／")}
              </span>
            </p>
          </div>
          <button
            type="button"
            className={`icon-btn ${props.pinned ? "icon-btn--on" : ""}`}
            aria-pressed={props.pinned}
            aria-label={props.pinned ? "取消釘選" : "釘選這站"}
            onClick={props.onTogglePin}
          >
            {props.pinned ? "★" : "☆"}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="關閉車站面板"
            onClick={props.onClose}
          >
            ×
          </button>
        </div>
        {station.codes.length > 1 && (
          <div
            className="segmented segmented--lines"
            role="radiogroup"
            aria-label="切換路線"
          >
            {station.codes.map((c) => {
              const line = lineById.get(c.lineId)!;
              const on = c.code === lineCode;
              return (
                <button
                  key={c.code}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`segmented__item ${on ? "segmented__item--on" : ""}`}
                  onClick={() => props.onLineChange(c.code)}
                >
                  <LineBadge line={line} /> {line.nameZh}
                </button>
              );
            })}
          </div>
        )}
        {walkTransfers.map((s) => (
          <p key={s.id} className="panel__walk">
            可轉乘{" "}
            {s.codes.map((c) => lineById.get(c.lineId)?.nameZh).join("、")}「
            {s.nameZh}」站：<strong>需出站步行</strong>
          </p>
        ))}
      </header>

      {!schedule ? (
        props.scheduleError ? (
          <p className="nodata" role="alert">
            無法載入時刻表（{props.scheduleError}）。請檢查網路後重新整理。
          </p>
        ) : (
          <p className="nodata" role="status">
            正在載入時刻表…
          </p>
        )
      ) : (
        <ScheduleSections
          schedule={schedule}
          dayType={dayType}
          todayType={todayType}
          isToday={isToday}
          onDayTypeChange={props.onDayTypeChange}
        />
      )}

      <TravelList network={network} travel={props.travel} />

      <footer className="panel__footer">
        <p>
          資料日期：{schedule?.dataDate ?? "無資料"}
          （資料來源：交通部運輸資料流通服務平臺 TDX）
        </p>
        <p>國定假日、跨年等特殊班次以營運單位公告為準。</p>
        {props.holidayNote && <p>{props.holidayNote}</p>}
      </footer>
    </div>
  );
}

function ScheduleSections({
  schedule,
  dayType,
  todayType,
  isToday,
  onDayTypeChange,
}: {
  schedule: LineSchedule;
  dayType: DayTypeId;
  todayType: DayTypeId;
  isToday: boolean;
  onDayTypeChange: (d: DayTypeId) => void;
}) {
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="班表">
        {schedule.dayTypes.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={d === dayType}
            className={`segmented__item ${d === dayType ? "segmented__item--on" : ""}`}
            onClick={() => onDayTypeChange(d)}
          >
            {DAY_TYPE_LABEL[d]}
            {d === todayType && <span className="segmented__today">今天</span>}
          </button>
        ))}
      </div>

      <FirstLast schedule={schedule} />

      {schedule.status === "timetable" && isToday && (
        <NextTrains directions={schedule.directions} />
      )}
      {schedule.status === "timetable" && isToday && (
        <LastCountdown directions={schedule.directions} />
      )}

      {schedule.status === "timetable" && (
        <FullTimetable directions={schedule.directions} />
      )}
      {schedule.status === "frequency" && <Frequency schedule={schedule} />}
      {schedule.status === "none" && (
        <Section title="全日時刻表" id="sec-full">
          <NoData />
        </Section>
      )}
    </>
  );
}

function Section({
  title,
  children,
  id,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  id?: string;
  aside?: React.ReactNode;
}) {
  return (
    <section className="section" aria-labelledby={id}>
      <div className="section__head">
        <h3 className="section__title" id={id}>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function NoData({ text = "無資料" }: { text?: string }) {
  return (
    <p className="nodata" role="status">
      <span aria-hidden="true">⚠</span> {text}
    </p>
  );
}

function FirstLast({ schedule }: { schedule: LineSchedule }) {
  return (
    <Section
      title="首末班車"
      id="sec-firstlast"
      aside={
        <span className="firstlast__cols" aria-hidden="true">
          <span>首班</span>
          <span>末班</span>
        </span>
      }
    >
      {schedule.status === "none" || schedule.directions.length === 0 ? (
        <NoData text="無資料：這個班表沒有首末班車資料" />
      ) : (
        <table className="firstlast">
          <thead className="visually-hidden">
            <tr>
              <th scope="col">方向</th>
              <th scope="col">首班</th>
              <th scope="col">末班</th>
            </tr>
          </thead>
          <tbody>
            {schedule.directions.map((d, i) => {
              const newGroup =
                i > 0 && schedule.directions[i - 1].direction !== d.direction;
              return (
                <tr
                  key={d.destCode}
                  className={`${d.shortTurn ? "firstlast__short" : ""} ${newGroup ? "firstlast__group" : ""}`}
                >
                  <th scope="row">
                    {d.headsign}
                    {d.shortTurn && <span className="tag">區間車</span>}
                  </th>
                  <td>{d.first ?? "無資料"}</td>
                  <td>{d.last ?? "無資料"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function NextTrains({ directions }: { directions: DirectionSchedule[] }) {
  const rows = directions.filter((d) => d.next);
  return (
    <Section title="即將發車" id="sec-next">
      {rows.length === 0 ? (
        <NoData />
      ) : (
        <ul className="next">
          {rows.map((d) => (
            <li key={d.destCode} className={d.shortTurn ? "next--short" : ""}>
              <span className="next__dir">{d.headsign}</span>
              <span className="next__times">
                {d.next!.length ? (
                  d.next!.map((t, i) => <time key={i}>{t}</time>)
                ) : (
                  <span>今天已無班次</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function LastCountdown({ directions }: { directions: DirectionSchedule[] }) {
  const rows = directions.filter((d) => d.lastCountdown !== null);
  if (!rows.length) return null;
  return (
    <div className="countdown" role="status">
      {rows.map((d) => (
        <p
          key={d.destCode}
          className={d.lastCountdown === "departed" ? "countdown--gone" : ""}
        >
          <span aria-hidden="true">
            {d.lastCountdown === "departed" ? "⛔" : "⏱"}
          </span>{" "}
          {d.headsign}：
          {d.lastCountdown === "departed" ? (
            <strong>末班車已開出</strong>
          ) : (
            <>
              距離末班車還有 <strong>{d.lastCountdown} 分鐘</strong>
            </>
          )}
        </p>
      ))}
    </div>
  );
}

function FullTimetable({ directions }: { directions: DirectionSchedule[] }) {
  const withHours = directions.filter((d) => d.hours);
  const [sel, setSel] = useState(0);
  const current = withHours[Math.min(sel, withHours.length - 1)];
  return (
    <Section title="全日時刻表" id="sec-full">
      {!current ? (
        <NoData />
      ) : (
        <>
          <div className="chips" role="radiogroup" aria-label="選擇方向">
            {withHours.map((d, i) => (
              <button
                key={d.destCode}
                type="button"
                role="radio"
                aria-checked={d === current}
                className={`chip ${d === current ? "chip--on" : ""}`}
                onClick={() => setSel(i)}
              >
                {d.headsign}
                {d.shortTurn && "（區間）"}
              </button>
            ))}
          </div>
          <p className="legend">
            <span className="mark mark--first">首</span> 首班車　
            <span className="mark mark--last">末</span> 末班車
          </p>
          <table className="hours">
            <tbody>
              {current.hours!.map((h) => (
                <tr key={h.hour}>
                  <th scope="row">{h.hour}</th>
                  <td>
                    {h.items.map((it, i) => (
                      <span
                        key={i}
                        className={`minute ${it.mark ? `minute--${it.mark}` : ""}`}
                      >
                        {it.text}
                        {it.mark && (
                          <span className={`mark mark--${it.mark}`}>
                            {it.mark === "first" ? "首" : "末"}
                          </span>
                        )}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Section>
  );
}

function Frequency({ schedule }: { schedule: LineSchedule }) {
  return (
    <Section title="班距" id="sec-freq">
      <p className="note">
        這條路線沒有逐班時刻，只提供班距，所以不顯示「即將發車」和全日時刻表。
      </p>
      {schedule.headways?.length ? (
        <table className="freq">
          <tbody>
            {schedule.headways.map((h) => (
              <tr key={h.start}>
                <th scope="row">
                  {h.start}–{h.end}
                </th>
                <td>
                  約 {h.min === h.max ? h.min : `${h.min}–${h.max}`} 分一班
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <NoData />
      )}
    </Section>
  );
}

function TravelList({
  network,
  travel,
}: {
  network: Network;
  travel: TravelResult[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const stationById = useMemo(
    () => new Map(network.stations.map((s) => [s.id, s])),
    [network],
  );
  const lineById = useMemo(
    () => new Map(network.lines.map((l) => [l.id, l])),
    [network],
  );
  const sorted = useMemo(
    () =>
      [...travel].sort(
        (a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity),
      ),
    [travel],
  );
  const shown = showAll ? sorted : sorted.slice(0, 20);
  return (
    <Section title="到各站" id="sec-travel">
      <ul className="travel">
        {shown.map((t) => {
          const s = stationById.get(t.stationId)!;
          const expanded = open === t.stationId;
          return (
            <li key={t.stationId}>
              <button
                type="button"
                className="travel__row"
                aria-expanded={expanded}
                disabled={!t.fastest}
                onClick={() => setOpen(expanded ? null : t.stationId)}
              >
                <span className="travel__badges">
                  {s.codes.map((c) => (
                    <LineBadge key={c.code} line={lineById.get(c.lineId)!} />
                  ))}
                </span>
                <span className="travel__name">{s.nameZh}</span>
                <span className="travel__min">
                  {t.minutes == null ? "無資料" : `${t.minutes} 分`}
                </span>
                {t.fastest && (
                  <span className="travel__chev" aria-hidden="true">
                    {expanded ? "▴" : "▾"}
                  </span>
                )}
              </button>
              {expanded && t.fastest && (
                <div className="travel__detail">
                  <Plan
                    title={t.fewestTransfers ? "最快" : "最快（也是最少轉乘）"}
                    plan={t.fastest}
                  />
                  {t.fewestTransfers && (
                    <Plan title="最少轉乘" plan={t.fewestTransfers} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {sorted.length > shown.length && (
        <button type="button" className="more" onClick={() => setShowAll(true)}>
          顯示全部 {sorted.length} 站
        </button>
      )}
    </Section>
  );
}

function Plan({
  title,
  plan,
}: {
  title: string;
  plan: NonNullable<TravelResult["fastest"]>;
}) {
  return (
    <div className="plan">
      <p className="plan__title">
        {title}：{plan.minutes} 分・轉乘 {plan.transfers} 次
      </p>
      <ol className="plan__steps">
        {plan.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  );
}
