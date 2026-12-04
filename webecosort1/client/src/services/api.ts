
import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api'
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ecosort_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export async function getDashboard() {
  return (await api.get('/admin/dashboard')).data
}

export async function loginAdmin(email: string, password: string) {
  const response = await api.post('/auth/login', {
    email,
    password
  })

  localStorage.setItem('ecosort_token', response.data.token)
  localStorage.removeItem('ecosort_demo')

  return response.data.admin
}
export async function getAnalytics() {
  return (await api.get('/analytics')).data
}