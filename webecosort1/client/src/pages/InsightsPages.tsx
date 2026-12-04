import { useEffect, useState } from 'react'
import {
  CheckCheck,
  Download,
  FileSpreadsheet,
  Leaf,
  Send,
  SlidersHorizontal
} from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { api, getAnalytics } from '../services/api'
import type { Notification } from '../types'

type WasteCollectionSummary = {
  wasteType: string
  _sum?: {
    weightKg?: number | null
  }
  _count?: number | {
    _all?: number
    weightKg?: number
  }
}

type PickupStatusSummary = {
  status: string
  _count?: number | {
    _all?: number
  }
}

type AnalyticsResponse = {
  collections: WasteCollectionSummary[]
  pickupStatus: PickupStatusSummary[]
}

const wasteLabels: Record<string, string> = {
  DRY: 'Dry Waste',
  WET: 'Wet Waste',
  METAL: 'Metal Waste',
  EWASTE: 'E-Waste'
}

const wasteColors: Record<string, string> = {
  DRY: '#3b82f6',
  WET: '#16a34a',
  METAL: '#f59e0b',
  EWASTE: '#8b5cf6'
}

const pickupLabels: Record<string, string> = {
  UNASSIGNED: 'Unassigned',
  PENDING: 'Pending',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  OVERDUE: 'Overdue'
}

const pickupColors: Record<string, string> = {
  UNASSIGNED: '#94a3b8',
  PENDING: '#f59e0b',
  ASSIGNED: '#3b82f6',
  IN_PROGRESS: '#8b5cf6',
  COMPLETED: '#16a34a',
  CANCELLED: '#64748b',
  OVERDUE: '#ef4444'
}

function getGroupCount(count: PickupStatusSummary['_count']): number {
  if (typeof count === 'number') return count
  return Number(count?._all ?? 0)
}

export function AnalyticsPage({
  kind
}: {
  kind: 'waste' | 'collection' | 'wards'
}) {
  const title =
    kind === 'waste'
      ? 'Waste Analytics'
      : kind === 'collection'
        ? 'Collection Analytics'
        : 'Ward Analytics'

  const [collections, setCollections] = useState<WasteCollectionSummary[]>([])
  const [pickupStatus, setPickupStatus] = useState<PickupStatusSummary[]>([])
  const [loading, setLoading] = useState(kind !== 'wards')
  const [error, setError] = useState('')

  useEffect(() => {
    if (kind === 'wards') {
      setLoading(false)
      return
    }

    let active = true

    async function fetchAnalytics() {
      try {
        setLoading(true)
        setError('')

        const data = (await getAnalytics()) as AnalyticsResponse

        if (active) {
          setCollections(data.collections || [])
          setPickupStatus(data.pickupStatus || [])
        }
      } catch {
        if (active) {
          setError('Unable to load analytics. Please try again.')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    fetchAnalytics()

    return () => {
      active = false
    }
  }, [kind])

  // Waste Analytics calculations
  const categoryData = collections.map((item) => ({
    type: item.wasteType,
    label: wasteLabels[item.wasteType] || item.wasteType,
    weight: Number(item._sum?.weightKg || 0),
    color: wasteColors[item.wasteType] || '#64748b'
  }))

  const totalWeight = categoryData.reduce(
    (sum, item) => sum + item.weight,
    0
  )

  const totalCollections = collections.reduce((sum, item) => {
    const count =
      typeof item._count === 'number'
        ? item._count
        : item._count?._all ?? item._count?.weightKg ?? 0

    return sum + Number(count)
  }, 0)

  const categories = categoryData
    .map((item) => ({
      ...item,
      percentage:
        totalWeight > 0
          ? (item.weight / totalWeight) * 100
          : 0
    }))
    .sort((a, b) => b.weight - a.weight)

  // Collection Analytics calculations
  const statusData = pickupStatus
    .map((item) => ({
      status: item.status,
      label: pickupLabels[item.status] || item.status,
      count: getGroupCount(item._count),
      color: pickupColors[item.status] || '#64748b'
    }))
    .sort((a, b) => {
      const order = [
        'COMPLETED',
        'IN_PROGRESS',
        'ASSIGNED',
        'PENDING',
        'UNASSIGNED',
        'OVERDUE',
        'CANCELLED'
      ]
      return order.indexOf(a.status) - order.indexOf(b.status)
    })

  const totalRequests = statusData.reduce(
    (sum, item) => sum + item.count,
    0
  )

  const completedPickups =
    statusData.find((item) => item.status === 'COMPLETED')?.count || 0

  const pendingPickups = statusData
    .filter((item) =>
      ['PENDING', 'UNASSIGNED'].includes(item.status)
    )
    .reduce((sum, item) => sum + item.count, 0)

  const completionRate =
    totalRequests > 0
      ? (completedPickups / totalRequests) * 100
      : 0

  const chartSegments = statusData.filter((item) => item.count > 0)
  let statusGradientOffset = 0
  const statusGradient = chartSegments
    .map((item) => {
      const percentage = (item.count / totalRequests) * 100
      const segment = `${item.color} ${statusGradientOffset}% ${statusGradientOffset + percentage}%`
      statusGradientOffset += percentage
      return segment
    })
    .join(', ')

  const wasteChartSegments = categories.filter((item) => item.weight > 0)
  let wasteGradientOffset = 0
  const wasteGradient = wasteChartSegments
    .map((item) => {
      const segment = `${item.color} ${wasteGradientOffset}% ${wasteGradientOffset + item.percentage}%`
      wasteGradientOffset += item.percentage
      return segment
    })
    .join(', ')

  return (
    <>
      <PageHeader
        eyebrow={`ANALYTICS / ${kind.toUpperCase()}`}
        title={title}
        description="Operational metrics are populated from recorded backend activity."
        action={
          <button className="secondary-button">
            <SlidersHorizontal size={16} />
            Filter
          </button>
        }
      />

      {kind === 'wards' ? (
        <section className="panel table-panel">
          <div className="empty-state">
            Ward analytics are not configured on this page yet.
          </div>
        </section>
      ) : loading ? (
        <section className="panel table-panel">
          <div className="empty-state">Loading analytics...</div>
        </section>
      ) : error ? (
        <section className="panel table-panel">
          <div className="empty-state">{error}</div>
        </section>
      ) : kind === 'waste' ? (
        totalWeight <= 0 ? (
          <section className="panel table-panel">
            <div className="empty-state">
              No waste collection records are available yet.
              Complete a pickup to view waste analytics.
            </div>
          </section>
        ) : (
          <div className="waste-analytics">
            <section className="analytics-summary">
              <article className="panel setting-card">
                <span>Total Estimated Waste Collected</span>
                <h2>{totalWeight.toFixed(2)} kg</h2>
                <small>Based on recorded collection data</small>
              </article>

              <article className="panel setting-card">
                <span>Completed Collections</span>
                <h2>{totalCollections}</h2>
                <small>Total recorded waste collection entries</small>
              </article>

              <article className="panel setting-card">
                <span>Waste Categories</span>
                <h2>{categoryData.length}</h2>
                <small>Categories with collection records</small>
              </article>
            </section>

            <section className="panel table-panel">
              <div className="analytics-section-heading">
                <div>
                  <h2>Waste Category Distribution</h2>
                  <p>Share of estimated recorded collection weight by category</p>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '28px',
                  padding: '20px 0'
                }}
              >
                <div
                  role="img"
                  aria-label={`Waste category distribution: ${wasteChartSegments
                    .map((item) => `${item.label} ${item.percentage.toFixed(1)} percent`)
                    .join(', ')}`}
                  style={{
                    width: '190px',
                    height: '190px',
                    flex: '0 0 190px',
                    borderRadius: '50%',
                    background: `conic-gradient(${wasteGradient})`,
                    display: 'grid',
                    placeItems: 'center'
                  }}
                >
                  <div
                    style={{
                      width: '118px',
                      height: '118px',
                      borderRadius: '50%',
                      background: 'var(--panel, #171d19)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <strong style={{ fontSize: '22px' }}>{totalWeight.toFixed(2)}</strong>
                    <span style={{ fontSize: '12px', color: 'var(--muted, #94a3b8)' }}>
                      Estimated kg
                    </span>
                  </div>
                </div>

                <div style={{ flex: '1 1 230px', minWidth: '220px' }}>
                  {wasteChartSegments.map((item) => (
                    <div
                      key={item.type}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '16px',
                        padding: '9px 0'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            background: item.color,
                            flex: '0 0 10px'
                          }}
                        />
                        <span>{item.label}</span>
                      </div>
                      <strong>{item.weight.toFixed(2)} kg ({item.percentage.toFixed(1)}%)</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="panel table-panel">
              <div className="analytics-section-heading">
                <div>
                  <h2>Category-wise Collection Details</h2>
                  <p>Breakdown of recorded collections by waste type</p>
                </div>
              </div>

              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Waste Category</th>
                      <th>Estimated Weight</th>
                      <th>Percentage Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((item) => (
                      <tr key={item.type}>
                        <td>{item.label}</td>
                        <td>{item.weight.toFixed(2)} kg</td>
                        <td>{item.percentage.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      ) : totalRequests === 0 ? (
        <section className="panel table-panel">
          <div className="empty-state">
            No pickup requests are available yet.
            Create pickup requests to view collection analytics.
          </div>
        </section>
      ) : (
        <div className="waste-analytics">
          <section className="analytics-summary">
            <article className="panel setting-card">
              <span>Total Pickup Requests</span>
              <h2>{totalRequests}</h2>
              <small>Across all recorded pickup statuses</small>
            </article>

            <article className="panel setting-card">
              <span>Completed Pickups</span>
              <h2>{completedPickups}</h2>
              <small>Successfully completed requests</small>
            </article>

            <article className="panel setting-card">
              <span>Pending Pickups</span>
              <h2>{pendingPickups}</h2>
              <small>Pending and unassigned requests</small>
            </article>

            <article className="panel setting-card">
              <span>Completion Rate</span>
              <h2>{completionRate.toFixed(1)}%</h2>
              <small>Completed requests / total requests</small>
            </article>
          </section>

          <section className="panel table-panel">
            <div className="analytics-section-heading">
              <div>
                <h2>Pickup Status Overview</h2>
                <p>Share of requests in each current operational status</p>
              </div>
            </div>

            <div
              className="collection-chart-layout"
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '28px',
                padding: '20px 0'
              }}
            >
              <div
                role="img"
                aria-label={`Pickup status distribution: ${chartSegments
                  .map((item) => `${item.label} ${((item.count / totalRequests) * 100).toFixed(1)} percent`)
                  .join(', ')}`}
                style={{
                  width: '190px',
                  height: '190px',
                  flex: '0 0 190px',
                  borderRadius: '50%',
                  background: `conic-gradient(${statusGradient})`,
                  display: 'grid',
                  placeItems: 'center'
                }}
              >
                <div
                  style={{
                    width: '118px',
                    height: '118px',
                    borderRadius: '50%',
                    background: 'var(--panel, #171d19)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <strong style={{ fontSize: '25px' }}>{totalRequests}</strong>
                  <span style={{ fontSize: '12px', color: 'var(--muted, #94a3b8)' }}>
                    Total requests
                  </span>
                </div>
              </div>

              <div style={{ flex: '1 1 230px', minWidth: '220px' }}>
                {chartSegments.map((item) => {
                  const percentage = (item.count / totalRequests) * 100

                  return (
                    <div
                      key={item.status}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '16px',
                        padding: '9px 0'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            background: item.color,
                            flex: '0 0 10px'
                          }}
                        />
                        <span>{item.label}</span>
                      </div>
                      <strong>
                        {item.count} ({percentage.toFixed(1)}%)
                      </strong>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          <section className="panel table-panel">
            <div className="analytics-section-heading">
              <div>
                <h2>Pickup Status Details</h2>
                <p>Actual pickup request counts by status</p>
              </div>
            </div>

            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Pickup Status</th>
                    <th>Number of Requests</th>
                    <th>Percentage</th>
                  </tr>
                </thead>
                <tbody>
                  {statusData.map((item) => {
                    const percentage =
                      totalRequests > 0
                        ? (item.count / totalRequests) * 100
                        : 0

                    return (
                      <tr key={item.status}>
                        <td>{item.label}</td>
                        <td>{item.count}</td>
                        <td>{percentage.toFixed(1)}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

export function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([])

  useEffect(() => {
    api.get<Notification[]>('/notifications')
      .then(({ data }) => setItems(data))
      .catch(() => {})
  }, [])

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM / EVENT STREAM"
        title="Notifications"
        description="Live operational events from bins, field collection, fleet coverage, and residents."
        action={
          <button className="secondary-button">
            <CheckCheck size={16} />
            Mark all read
          </button>
        }
      />

      <section className="notification-panel">
        {items.length === 0 ? (
          <div className="empty-state">No notifications yet.</div>
        ) : (
          items.map((item, i) => (
            <article
              className={`notification-card ${!item.readAt ? 'unread' : ''}`}
              key={item.id}
            >
              <div className={`notification-icon ni-${i % 4}`}>
                <span>{item.kind?.slice(0, 1) || '·'}</span>
              </div>

              <div>
                <div>
                  <b>{item.title}</b>
                  {!item.readAt && <span className="new-tag">NEW</span>}
                </div>
                <p>{item.body}</p>
                <small>{new Date(item.createdAt).toLocaleString()}</small>
              </div>

              <button className="row-action">
                {item.readAt ? 'Archived' : 'Mark read'}
              </button>
            </article>
          ))
        )}
      </section>
    </>
  )
}

export function ReportsPage() {
  const reports = [
    'Waste Collection Report',
    'Pickup Performance Report',
    'Driver Performance Report',
    'Ward Performance Report',
    'Complaints Report'
  ]

  return (
    <>
      <PageHeader
        eyebrow="ANALYTICS / EXPORTS"
        title="Reports"
        description="Generate exports from recorded municipal operations."
        action={
          <button className="primary-button">
            <Send size={16} />
            Schedule report
          </button>
        }
      />

      <section className="report-grid">
        {reports.map((title, i) => (
          <article className="report-card" key={title}>
            <div className={`report-icon ri-${i % 3}`}>
              <FileSpreadsheet size={22} />
            </div>
            <h2>{title}</h2>
            <p>Report data will appear after records are created.</p>
            <div>
              <select defaultValue="Today">
                <option>Today</option>
                <option>Last 7 days</option>
                <option>Last 30 days</option>
              </select>
              <button className="secondary-button">
                <Download size={15} />
                CSV
              </button>
            </div>
          </article>
        ))}
      </section>

      <section className="impact-banner">
        <Leaf size={29} />
        <div>
          <p className="eyebrow">ECOLOGICAL IMPACT</p>
          <b>No collection impact recorded yet.</b>
          <span>Record completed collections to calculate this metric.</span>
        </div>
      </section>
    </>
  )
}

export function SettingsPage() {
  return (
    <>
      <PageHeader
        eyebrow="SYSTEM / CONFIGURATION"
        title="Settings"
        description="Manage operational thresholds and integration defaults. The three thresholds below are intentionally separate."
      />

      <section className="settings-grid">
        <article className="panel setting-card">
          <b>AI Classification confidence</b>
          <span>80% · Edge AI acceptance threshold</span>
          <input type="range" defaultValue="80" />
          <small>
            Below this, the Raspberry Pi should use its fallback
            classification flow. This does not create pickups.
          </small>
        </article>

        <article className="panel setting-card">
          <b>Household pickup alert</b>
          <span>90% · Automatic pickup creation</span>
          <input type="range" defaultValue="90" />
          <small>
            At or above 90%, the backend checks for one active household +
            waste-type request and routes it to the active ward fleet.
          </small>
        </article>

        <article className="panel setting-card">
          <b>Municipal route planning</b>
          <span>85% · Suggested collection queue</span>
          <input type="range" defaultValue="85" />
          <small>
            Used to prepare routes before pickups are critical; it does not
            replace the 90% pickup trigger.
          </small>
        </article>
      </section>
    </>
  )
}
