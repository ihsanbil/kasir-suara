import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { rupiah } from '../lib/format.js'

/**
 * Peta titik jualan dengan Leaflet dan peta dasar OpenStreetMap (gratis,
 * tanpa API key). Lingkaran makin besar makin tinggi omzetnya; titik
 * terbaik diberi warna kuning terpal.
 */
export function SalesMap({ spots, names, selected, onSelect }) {
  const box = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)

  useEffect(() => {
    map.current = L.map(box.current, { scrollWheelZoom: false, attributionControl: true })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => map.current.remove()
  }, [])

  useEffect(() => {
    const group = layer.current
    group.clearLayers()
    if (!spots.length) return
    const styles = getComputedStyle(box.current)
    const green = styles.getPropertyValue('--color-rolling').trim() || '#0e5a4a'
    const yellow = styles.getPropertyValue('--color-terpal').trim() || '#f4b400'
    const ink = styles.getPropertyValue('--color-tinta').trim() || '#17211e'
    const max = Math.max(...spots.map((s) => s.revenue))
    spots.forEach((spot, index) => {
      const isTop = index === 0
      const isSelected = spot.key === selected
      const marker = L.circleMarker([spot.center.lat, spot.center.lng], {
        radius: 10 + Math.sqrt(spot.revenue / max) * 18,
        color: isSelected ? ink : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: isTop ? yellow : green,
        fillOpacity: 0.85,
      })
      marker.bindTooltip(`${index + 1}. ${names[spot.key] || `Titik ${index + 1}`}: ${rupiah(spot.revenue)}`, { direction: 'top' })
      marker.on('click', () => onSelect(spot.key))
      marker.addTo(group)
    })
  }, [spots, names, selected, onSelect])

  // Peta hanya diatur ulang saat daftar titik berubah, bukan saat titik dipilih.
  useEffect(() => {
    if (!spots.length) return
    map.current.fitBounds(L.latLngBounds(spots.map((s) => [s.center.lat, s.center.lng])).pad(0.25), { maxZoom: 16 })
  }, [spots])

  return <div ref={box} className="h-80 w-full overflow-hidden rounded-2xl ring-1 ring-garis lg:h-96" role="img" aria-label="Peta titik jualan" />
}
