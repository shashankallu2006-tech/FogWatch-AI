import axios from 'axios'
export async function searchPlaces(query) {
  if (query.trim().length < 3) return []
  const { data } = await axios.get('https://nominatim.openstreetmap.org/search', { params:{ q:query, format:'jsonv2', limit:5 }, headers:{ 'Accept-Language':'en' } })
  return data.map(p => ({ label:p.display_name.split(',').slice(0,3).join(','), lat:+p.lat, lng:+p.lon }))
}
